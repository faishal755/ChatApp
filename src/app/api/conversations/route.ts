import { auth } from "@/auth";
import connectDb from "@/lib/db";
import { serializeConversation } from "@/lib/serializers";
import Conversation from "@/models/conversation.model";
import Message from "@/models/message.model";
import User from "@/models/user.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  const currentUserId = session?.user?.id;
  if (!currentUserId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDb();

    const chats = await Conversation.find({ participants: currentUserId })
      .populate("participants", "_id name email")
      .populate({
        path: "lastMessage",
        select: "_id text imageUrl sender createdAt",
        populate: { path: "sender", select: "_id name email" },
      })
      .sort({ updatedAt: -1 })
      .lean();

    return NextResponse.json({
      conversations: chats.map((chat) =>
        serializeConversation(
          chat as unknown as Parameters<typeof serializeConversation>[0],
          currentUserId
        )
      ),
    });
  } catch (error) {
    console.error("GET /api/conversations error:", error);
    return NextResponse.json(
      { message: "Failed to load conversations" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  const currentUserId = session?.user?.id;
  if (!currentUserId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDb();
    const body = await req.json();

    // Group creation path
    if (body?.isGroup) {
      const name = typeof body?.name === "string" ? body.name.trim() : "";
      const rawMembers: unknown[] = Array.isArray(body?.memberIds)
        ? body.memberIds
        : [];

      if (!name) {
        return NextResponse.json(
          { message: "Group name is required" },
          { status: 400 }
        );
      }

      const validMemberIds = Array.from(
        new Set(
          rawMembers
            .filter(
              (id): id is string =>
                typeof id === "string" && mongoose.Types.ObjectId.isValid(id)
            )
            .concat(currentUserId)
        )
      );

      if (validMemberIds.length < 2) {
        return NextResponse.json(
          { message: "Select at least one other member for a group" },
          { status: 400 }
        );
      }

      const count = await User.countDocuments({ _id: { $in: validMemberIds } });
      if (count !== validMemberIds.length) {
        return NextResponse.json(
          { message: "One or more selected members do not exist" },
          { status: 400 }
        );
      }

      const createdGroup = await Conversation.create({
        participants: validMemberIds,
        isGroup: true,
        name,
        admin: currentUserId,
      });

      const populatedGroup = await Conversation.findById(createdGroup._id)
        .populate("participants", "_id name email")
        .lean();

      return NextResponse.json(
        {
          created: true,
          conversation: serializeConversation(
            populatedGroup as unknown as Parameters<
              typeof serializeConversation
            >[0],
            currentUserId
          ),
        },
        { status: 201 }
      );
    }

    // 1-on-1 Find-or-Create path
    const recipientId = body?.recipientId?.trim?.() || "";

    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
      return NextResponse.json(
        { message: "Valid recipientId is required" },
        { status: 400 }
      );
    }

    if (recipientId === currentUserId) {
      return NextResponse.json(
        { message: "Cannot start a conversation with yourself" },
        { status: 400 }
      );
    }

    const recipientExists = await User.exists({ _id: recipientId });
    if (!recipientExists) {
      return NextResponse.json(
        { message: "Recipient user not found" },
        { status: 404 }
      );
    }

    // Reuse existing 1-on-1 chat if one already exists
    const existing = await Conversation.findOne({
      isGroup: false,
      participants: { $all: [currentUserId, recipientId], $size: 2 },
    })
      .populate("participants", "_id name email")
      .populate({
        path: "lastMessage",
        select: "_id text imageUrl sender createdAt",
        populate: { path: "sender", select: "_id name email" },
      })
      .lean();

    if (existing) {
      return NextResponse.json({
        created: false,
        conversation: serializeConversation(
          existing as unknown as Parameters<typeof serializeConversation>[0],
          currentUserId
        ),
      });
    }

    // Otherwise create a new 1-on-1 chat
    const created = await Conversation.create({
      participants: [currentUserId, recipientId],
      isGroup: false,
    });

    const populated = await Conversation.findById(created._id)
      .populate("participants", "_id name email")
      .lean();

    return NextResponse.json(
      {
        created: true,
        conversation: serializeConversation(
          populated as unknown as Parameters<typeof serializeConversation>[0],
          currentUserId
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/conversations error:", error);
    return NextResponse.json(
      { message: "Failed to create conversation" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  const currentUserId = session?.user?.id;
  if (!currentUserId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDb();
    const body = await req.json();
    const conversationId = body?.conversationId?.trim?.() || "";

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return NextResponse.json(
        { message: "Valid conversationId is required" },
        { status: 400 }
      );
    }

    const chat = await Conversation.findById(conversationId)
      .select("participants")
      .lean();
    if (!chat) {
      return NextResponse.json(
        { message: "Conversation not found" },
        { status: 404 }
      );
    }

    const isMember = chat.participants.some(
      (id) => id.toString() === currentUserId
    );
    if (!isMember) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    await Conversation.updateOne(
      { _id: conversationId },
      { $set: { [`unreadCounts.${currentUserId}`]: 0 } }
    );
    await Message.updateMany(
      { conversation: conversationId, readBy: { $ne: currentUserId } },
      { $addToSet: { readBy: currentUserId } }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PATCH /api/conversations error:", error);
    return NextResponse.json(
      { message: "Failed to mark conversation as read" },
      { status: 500 }
    );
  }
}
