import { auth } from "@/auth";
import connectDb from "@/lib/db";
import Conversation from "@/models/conversation.model";
import Message from "@/models/message.model";
import User from "@/models/user.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

// Convert a MongoDB conversation document into clean JSON for the frontend
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatConversation(conv: any, currentUserId: string) {
  const unreadCounts = conv.unreadCounts;
  const unreadCount =
    unreadCounts instanceof Map
      ? (unreadCounts.get(currentUserId) ?? 0)
      : (unreadCounts?.[currentUserId] ?? 0);

  return {
    id: conv._id.toString(),
    isGroup: Boolean(conv.isGroup),
    name: conv.name ?? "",
    participants: (conv.participants ?? []).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (p: any) => ({
        id: p._id.toString(),
        name: p.name,
        email: p.email,
      })
    ),
    lastMessage: conv.lastMessage
      ? {
          id: conv.lastMessage._id.toString(),
          text: conv.lastMessage.text ?? "",
          imageUrl: conv.lastMessage.imageUrl ?? "",
          senderName: conv.lastMessage.sender?.name ?? "",
          createdAt: new Date(conv.lastMessage.createdAt).toISOString(),
        }
      : null,
    unreadCount,
    updatedAt: new Date(conv.updatedAt).toISOString(),
  };
}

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
        formatConversation(chat, currentUserId)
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
        conversation: formatConversation(existing, currentUserId),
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
        conversation: formatConversation(populated, currentUserId),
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
