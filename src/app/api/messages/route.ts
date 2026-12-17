import { auth } from "@/auth";
import connectDb from "@/lib/db";
import Conversation from "@/models/conversation.model";
import Message from "@/models/message.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

// Convert a MongoDB message document into clean JSON for the frontend
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatMessage(msg: any) {
  return {
    id: msg._id.toString(),
    conversationId: msg.conversation.toString(),
    sender: {
      id: msg.sender._id.toString(),
      name: msg.sender.name,
      email: msg.sender.email,
    },
    text: msg.text ?? "",
    imageUrl: msg.imageUrl ?? "",
    expiresAt: msg.expiresAt ? new Date(msg.expiresAt).toISOString() : null,
    createdAt: new Date(msg.createdAt).toISOString(),
  };
}

export async function GET(req: NextRequest) {
  const session = await auth();
  const currentUserId = session?.user?.id;
  if (!currentUserId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDb();

    const conversationId =
      req.nextUrl.searchParams.get("conversationId")?.trim() || "";
    const cursor = req.nextUrl.searchParams.get("cursor")?.trim() || "";
    const limit = Math.min(
      Math.max(Number(req.nextUrl.searchParams.get("limit")) || 20, 1),
      50
    );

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

    // Load messages older than cursor (newest-first in DB, then reverse for display)
    const now = new Date();
    const query: Record<string, unknown> = {
      conversation: conversationId,
      $or: [
        { expiresAt: null },
        { expiresAt: { $exists: false } },
        { expiresAt: { $gt: now } },
      ],
    };
    if (cursor) {
      if (!mongoose.Types.ObjectId.isValid(cursor)) {
        return NextResponse.json(
          { message: "Invalid pagination cursor" },
          { status: 400 }
        );
      }
      query._id = { $lt: new mongoose.Types.ObjectId(cursor) };
    }

    const rows = await Message.find(query)
      .populate("sender", "_id name email")
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const ordered = pageRows.reverse();
    const nextCursor = hasMore ? ordered[0]._id.toString() : null;

    return NextResponse.json({
      messages: ordered.map(formatMessage),
      hasMore,
      nextCursor,
    });
  } catch (error) {
    console.error("GET /api/messages error:", error);
    return NextResponse.json(
      { message: "Failed to load messages" },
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
    const conversationId = body?.conversationId?.trim?.() || "";
    const text = body?.text?.trim?.() || "";
    const imageUrl =
      typeof body?.imageUrl === "string" ? body.imageUrl.trim() : "";

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return NextResponse.json(
        { message: "Valid conversationId is required" },
        { status: 400 }
      );
    }

    if (!text && !imageUrl) {
      return NextResponse.json(
        { message: "Message text or imageUrl is required" },
        { status: 400 }
      );
    }

    const chat = await Conversation.findById(conversationId);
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

    const expiresAt =
      chat.disappearingSeconds > 0
        ? new Date(Date.now() + chat.disappearingSeconds * 1000)
        : null;

    const message = await Message.create({
      conversation: conversationId,
      sender: currentUserId,
      text,
      imageUrl,
      readBy: [currentUserId],
      expiresAt,
    });

    if (!chat.unreadCounts) {
      chat.unreadCounts = new Map();
    }
    chat.lastMessage = message._id;
    const participantIds = chat.participants.map((id) => id.toString());
    for (const pid of participantIds) {
      if (pid !== currentUserId) {
        chat.unreadCounts.set(pid, (chat.unreadCounts.get(pid) ?? 0) + 1);
      }
    }
    await chat.save();

    const populated = await Message.findById(message._id)
      .populate("sender", "_id name email")
      .lean();

    const cleanMessage = formatMessage(populated);

    const socketUrl =
      process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:5000";
    const secret = process.env.SOCKET_JWT_SECRET || process.env.AUTH_SECRET;
    if (secret) {
      fetch(`${socketUrl}/internal/new-message`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-internal-secret": secret,
        },
        body: JSON.stringify({ message: cleanMessage, participantIds }),
      }).catch(() => {});
    }

    return NextResponse.json({ message: cleanMessage }, { status: 201 });
  } catch (error) {
    console.error("POST /api/messages error:", error);
    return NextResponse.json(
      { message: "Failed to send message" },
      { status: 500 }
    );
  }
}
