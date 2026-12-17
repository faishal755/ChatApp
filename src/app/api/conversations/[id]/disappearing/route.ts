import { auth } from "@/auth";
import connectDb from "@/lib/db";
import { serializeConversation } from "@/lib/serializers";
import Conversation from "@/models/conversation.model";
import "@/models/message.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED_DURATIONS = new Set([0, 10, 60, 3600, 86400, 604800]);

export async function PATCH(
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
    const disappearingSeconds = Number(body?.disappearingSeconds);
    if (!ALLOWED_DURATIONS.has(disappearingSeconds)) {
      return NextResponse.json(
        { message: "Unsupported disappearing message timer" },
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

    const isMember = conversation.participants.some(
      (p) => p.toString() === currentUserId
    );
    if (!isMember) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    if (conversation.isGroup) {
      return NextResponse.json(
        { message: "Disappearing messages are only enabled for private chats" },
        { status: 400 }
      );
    }

    conversation.disappearingSeconds = disappearingSeconds;
    await conversation.save();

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
    console.error("PATCH /api/conversations/[id]/disappearing error:", error);
    return NextResponse.json(
      { message: "Failed to update disappearing timer" },
      { status: 500 }
    );
  }
}
