import { auth } from "@/auth";
import connectDb from "@/lib/db";
import Conversation from "@/models/conversation.model";
import Message from "@/models/message.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

export async function DELETE(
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
    const mode =
      req.nextUrl.searchParams.get("mode") === "clear" ? "clear" : "delete";

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      return NextResponse.json(
        { message: "Valid conversation id is required" },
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
        { message: "Only private 1-on-1 chats can be cleared or deleted here" },
        { status: 400 }
      );
    }

    await Message.deleteMany({ conversation: conversationId });

    if (mode === "clear") {
      conversation.lastMessage = null;
      conversation.unreadCounts.clear();
      await conversation.save();
      return NextResponse.json({ ok: true, mode: "clear", conversationId });
    }

    await Conversation.findByIdAndDelete(conversationId);
    return NextResponse.json({ ok: true, mode: "delete", conversationId });
  } catch (error) {
    console.error("DELETE /api/conversations/[id] error:", error);
    return NextResponse.json(
      { message: "Failed to update conversation" },
      { status: 500 }
    );
  }
}
