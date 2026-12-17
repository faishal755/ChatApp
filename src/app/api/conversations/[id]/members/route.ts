import { auth } from "@/auth";
import connectDb from "@/lib/db";
import Conversation from "@/models/conversation.model";
import "@/models/message.model";
import User from "@/models/user.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { serializeConversation } from "@/lib/serializers";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  const currentUserId = session?.user?.id;
  if (!currentUserId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id: conversationId } = await context.params;
    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      return NextResponse.json(
        { message: "Valid conversation id is required" },
        { status: 400 }
      );
    }

    const body = await req.json();
    const rawMembers: unknown[] = Array.isArray(body?.memberIds)
      ? body.memberIds
      : [];
    const memberIds = Array.from(
      new Set(
        rawMembers.filter(
          (id): id is string =>
            typeof id === "string" && mongoose.Types.ObjectId.isValid(id)
        )
      )
    );

    if (memberIds.length === 0) {
      return NextResponse.json(
        { message: "At least one valid memberId is required" },
        { status: 400 }
      );
    }

    await connectDb();
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return NextResponse.json(
        { message: "Conversation not found" },
        { status: 404 }
      );
    }

    if (!conversation.isGroup) {
      return NextResponse.json(
        { message: "Cannot add members to a 1-on-1 conversation" },
        { status: 400 }
      );
    }

    if (conversation.admin?.toString() !== currentUserId) {
      return NextResponse.json(
        { message: "Only the group admin can add members" },
        { status: 403 }
      );
    }

    const existingCount = await User.countDocuments({
      _id: { $in: memberIds },
    });
    if (existingCount !== memberIds.length) {
      return NextResponse.json(
        { message: "One or more users were not found" },
        { status: 404 }
      );
    }

    await Conversation.findByIdAndUpdate(conversationId, {
      $addToSet: { participants: { $each: memberIds } },
    });

    const updated = await Conversation.findById(conversationId)
      .populate("participants", "_id name email")
      .populate({
        path: "lastMessage",
        select: "_id text imageUrl sender createdAt",
        populate: { path: "sender", select: "_id name email" },
      })
      .lean();

    return NextResponse.json({
      conversation: serializeConversation(
        updated as unknown as Parameters<typeof serializeConversation>[0],
        currentUserId
      ),
    });
  } catch (error) {
    console.error("POST /api/conversations/[id]/members error:", error);
    return NextResponse.json(
      { message: "Failed to add group members" },
      { status: 500 }
    );
  }
}
