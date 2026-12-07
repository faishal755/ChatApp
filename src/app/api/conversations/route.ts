import { auth } from "@/auth";
import connectDb from "@/lib/db";
import Conversation from "@/models/conversation.model";
import "@/models/message.model";
import User from "@/models/user.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

interface PopulatedUser {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
}

interface PopulatedLastMessage {
  _id: mongoose.Types.ObjectId;
  text: string;
  imageUrl?: string;
  sender?: PopulatedUser;
  createdAt: Date;
}

function serializeConversation(
  conv: {
    _id: mongoose.Types.ObjectId;
    isGroup: boolean;
    name: string;
    participants: PopulatedUser[];
    lastMessage: PopulatedLastMessage | null;
    unreadCounts?: Map<string, number> | Record<string, number>;
    updatedAt: Date;
  },
  currentUserId: string
) {
  let unreadCount = 0;
  if (conv.unreadCounts instanceof Map) {
    unreadCount = conv.unreadCounts.get(currentUserId) ?? 0;
  } else if (conv.unreadCounts && typeof conv.unreadCounts === "object") {
    unreadCount = conv.unreadCounts[currentUserId] ?? 0;
  }

  return {
    id: conv._id.toString(),
    isGroup: Boolean(conv.isGroup),
    name: conv.name ?? "",
    participants: (conv.participants ?? []).map((p) => ({
      id: p._id.toString(),
      name: p.name,
      email: p.email,
    })),
    lastMessage: conv.lastMessage
      ? {
          id: conv.lastMessage._id.toString(),
          text: conv.lastMessage.text ?? "",
          imageUrl: conv.lastMessage.imageUrl ?? "",
          senderName: conv.lastMessage.sender?.name ?? "",
          createdAt: conv.lastMessage.createdAt.toISOString(),
        }
      : null,
    unreadCount,
    updatedAt: conv.updatedAt.toISOString(),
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
    const conversations = await Conversation.find({
      participants: currentUserId,
    })
      .populate("participants", "_id name email")
      .populate({
        path: "lastMessage",
        select: "_id text imageUrl sender createdAt",
        populate: { path: "sender", select: "_id name email" },
      })
      .sort({ updatedAt: -1 })
      .lean();

    return NextResponse.json({
      conversations: conversations.map((c) =>
        serializeConversation(
          c as unknown as Parameters<typeof serializeConversation>[0],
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
    const recipientId =
      typeof body?.recipientId === "string" ? body.recipientId.trim() : "";

    if (!recipientId || !mongoose.Types.ObjectId.isValid(recipientId)) {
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

    // Find-or-Create 1-on-1 conversation
    let existing = await Conversation.findOne({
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

    const createdDoc = await Conversation.create({
      participants: [currentUserId, recipientId],
      isGroup: false,
    });

    existing = await Conversation.findById(createdDoc._id)
      .populate("participants", "_id name email")
      .lean();

    return NextResponse.json(
      {
        created: true,
        conversation: serializeConversation(
          existing as unknown as Parameters<typeof serializeConversation>[0],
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
