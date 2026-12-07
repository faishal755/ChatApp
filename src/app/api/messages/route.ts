import { auth } from "@/auth";
import connectDb from "@/lib/db";
import Conversation from "@/models/conversation.model";
import Message from "@/models/message.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

interface PopulatedMessage {
  _id: mongoose.Types.ObjectId;
  conversation: mongoose.Types.ObjectId;
  sender: {
    _id: mongoose.Types.ObjectId;
    name: string;
    email: string;
  };
  text: string;
  imageUrl?: string;
  createdAt: Date;
}

function serializeMessage(msg: PopulatedMessage) {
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
    createdAt: msg.createdAt.toISOString(),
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
      req.nextUrl.searchParams.get("conversationId")?.trim() ?? "";
    const cursor = req.nextUrl.searchParams.get("cursor")?.trim() ?? "";
    const rawLimit = Number(req.nextUrl.searchParams.get("limit") ?? "20");
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.floor(rawLimit), 1), 50)
      : 20;

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      return NextResponse.json(
        { message: "Valid conversationId is required" },
        { status: 400 }
      );
    }

    const conversation = await Conversation.findById(conversationId)
      .select("participants")
      .lean();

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

    const query: Record<string, unknown> = { conversation: conversationId };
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
      messages: ordered.map((m) =>
        serializeMessage(m as unknown as PopulatedMessage)
      ),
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
    const conversationId =
      typeof body?.conversationId === "string"
        ? body.conversationId.trim()
        : "";
    const text = typeof body?.text === "string" ? body.text.trim() : "";

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      return NextResponse.json(
        { message: "Valid conversationId is required" },
        { status: 400 }
      );
    }

    if (!text) {
      return NextResponse.json(
        { message: "Message text is required" },
        { status: 400 }
      );
    }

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

    const message = await Message.create({
      conversation: conversationId,
      sender: currentUserId,
      text,
      readBy: [currentUserId],
    });

    conversation.lastMessage = message._id;
    for (const participantId of conversation.participants) {
      const pid = participantId.toString();
      if (pid !== currentUserId) {
        const prev = conversation.unreadCounts.get(pid) ?? 0;
        conversation.unreadCounts.set(pid, prev + 1);
      }
    }
    await conversation.save();

    const populated = await Message.findById(message._id)
      .populate("sender", "_id name email")
      .lean();

    return NextResponse.json(
      {
        message: serializeMessage(populated as unknown as PopulatedMessage),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/messages error:", error);
    return NextResponse.json(
      { message: "Failed to send message" },
      { status: 500 }
    );
  }
}
