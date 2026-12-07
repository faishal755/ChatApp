import type { ChatConversation, ChatUser } from "@/types/chat";

export function getConversationDisplay(
  conversation: ChatConversation,
  currentUserId: string
): { title: string; subtitle: string; initials: string; partner?: ChatUser } {
  if (conversation.isGroup) {
    const title = conversation.name || "Group Chat";
    return {
      title,
      subtitle: `${conversation.participants.length} members`,
      initials: getInitials(title),
    };
  }

  const partner =
    conversation.participants.find((p) => p.id !== currentUserId) ??
    conversation.participants[0];

  const title = partner?.name || "Unknown User";
  return {
    title,
    subtitle: partner?.email || "",
    initials: getInitials(title),
    partner,
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatMessageTime(isoDate: string): string {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
