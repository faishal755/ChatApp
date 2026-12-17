import mongoose from "mongoose";

export interface PopulatedUserDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
}

export interface PopulatedLastMessageDoc {
  _id: mongoose.Types.ObjectId;
  text: string;
  imageUrl?: string;
  sender?: PopulatedUserDoc;
  createdAt: Date;
}

export function serializeConversation(
  conv: {
    _id: mongoose.Types.ObjectId;
    isGroup: boolean;
    name: string;
    admin?: mongoose.Types.ObjectId | null;
    disappearingSeconds?: number;
    participants: PopulatedUserDoc[];
    lastMessage: PopulatedLastMessageDoc | null;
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
    adminId: conv.admin ? conv.admin.toString() : null,
    disappearingSeconds: conv.disappearingSeconds ?? 0,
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
          createdAt: new Date(conv.lastMessage.createdAt).toISOString(),
        }
      : null,
    unreadCount,
    updatedAt: new Date(conv.updatedAt).toISOString(),
  };
}
