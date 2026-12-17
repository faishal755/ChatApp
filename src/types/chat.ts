export interface ChatUser {
  id: string;
  name: string;
  email: string;
}

export interface TypingUser {
  userId: string;
  userName: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  sender: ChatUser;
  text: string;
  imageUrl?: string;
  expiresAt?: string | null;
  createdAt: string;
}

export interface ChatConversation {
  id: string;
  isGroup: boolean;
  name: string;
  adminId: string | null;
  disappearingSeconds: number;
  participants: ChatUser[];
  lastMessage: {
    id: string;
    text: string;
    imageUrl?: string;
    senderName: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  updatedAt: string;
}
