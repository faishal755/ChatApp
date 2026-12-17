"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  ChevronUp,
  Eraser,
  Loader2,
  MessageCircle,
  MoreVertical,
  Timer,
  Trash2,
  UserPlus,
} from "lucide-react";
import {
  formatMessageTime,
  getConversationDisplay,
} from "@/lib/chat-display";
import { formatNewMessageCount } from "@/lib/notifications";
import type { ChatConversation, ChatMessage, TypingUser } from "@/types/chat";

const DISAPPEARING_OPTIONS = [
  { label: "Off", seconds: 0 },
  { label: "10 seconds", seconds: 10 },
  { label: "1 minute", seconds: 60 },
  { label: "1 hour", seconds: 3600 },
  { label: "24 hours", seconds: 86400 },
  { label: "7 days", seconds: 604800 },
];

function formatDurationLabel(seconds: number): string {
  return (
    DISAPPEARING_OPTIONS.find((opt) => opt.seconds === seconds)?.label ??
    `${seconds}s`
  );
}

interface ChatWindowProps {
  currentUserId: string;
  conversation: ChatConversation | null;
  conversations: ChatConversation[];
  messages: ChatMessage[];
  typingUsers?: TypingUser[];
  onlineUserIds: Set<string>;
  loadingMessages: boolean;
  loadingOlder: boolean;
  hasMore: boolean;
  onSelectConversation: (conversationId: string) => void;
  onLoadOlder: () => void;
  onBackMobile: () => void;
  onOpenAddMembers: () => void;
  onClearChat: (conversationId: string) => Promise<void>;
  onDeleteChat: (conversationId: string) => Promise<void>;
  onSetDisappearing: (
    conversationId: string,
    seconds: number
  ) => Promise<void>;
}

function getTypingText(typingUsers: TypingUser[], isGroup: boolean) {
  if (typingUsers.length === 0) return "";
  if (!isGroup && typingUsers.length === 1) return "typing...";
  if (typingUsers.length === 1) return `${typingUsers[0].userName} is typing...`;
  return `${typingUsers.map((u) => u.userName).join(", ")} are typing...`;
}

export default function ChatWindow({
  currentUserId,
  conversation,
  conversations,
  messages,
  typingUsers = [],
  onlineUserIds,
  loadingMessages,
  loadingOlder,
  hasMore,
  onSelectConversation,
  onLoadOlder,
  onBackMobile,
  onOpenAddMembers,
  onClearChat,
  onDeleteChat,
  onSetDisappearing,
}: ChatWindowProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);
  const lastConversationIdRef = useRef<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || !conversation) return;

    const latestId =
      messages.length > 0 ? messages[messages.length - 1].id : null;
    const conversationChanged =
      lastConversationIdRef.current !== conversation.id;
    const appendedNewBottomMessage =
      latestId !== null && latestId !== lastMessageIdRef.current;
    const nearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight <
      140;

    if (
      conversationChanged ||
      appendedNewBottomMessage ||
      (typingUsers.length > 0 && nearBottom)
    ) {
      container.scrollTop = container.scrollHeight;
    }

    lastConversationIdRef.current = conversation.id;
    lastMessageIdRef.current = latestId;
  }, [conversation, messages, typingUsers.length]);

  if (!conversation) {
    const unreadConversations = conversations.filter((c) => c.unreadCount > 0);
    const totalUnread = unreadConversations.reduce(
      (sum, c) => sum + c.unreadCount,
      0
    );

    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-gray-50 p-6 overflow-y-auto">
        <div className="w-full max-w-md space-y-5 text-center">
          <div className="w-16 h-16 rounded-2xl bg-green-100 text-green-600 flex items-center justify-center mx-auto">
            <MessageCircle className="w-8 h-8" />
          </div>

          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Select a conversation
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              {totalUnread > 0
                ? `You have ${formatNewMessageCount(totalUnread)} across ${unreadConversations.length} ${unreadConversations.length === 1 ? "chat" : "chats"}.`
                : "Pick an existing chat from the sidebar or search for another user to start messaging."}
            </p>
          </div>

          {unreadConversations.length > 0 && (
            <div className="bg-white border border-green-200 rounded-2xl shadow-xs p-4 text-left space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-700">
                  <Bell className="w-3.5 h-3.5" />
                  Unread Chats
                </span>
                <span className="text-xs font-bold text-white bg-green-600 px-2.5 py-0.5 rounded-full">
                  {formatNewMessageCount(totalUnread)}
                </span>
              </div>

              <ul className="divide-y divide-gray-100">
                {unreadConversations.map((conv) => {
                  const { title, initials } = getConversationDisplay(
                    conv,
                    currentUserId
                  );

                  return (
                    <li key={conv.id}>
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conv.id)}
                        className="w-full flex items-center justify-between gap-3 py-2.5 px-2 rounded-xl hover:bg-green-50 transition text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-green-100 text-green-800 flex items-center justify-center text-xs font-bold shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900 truncate">
                              {title}
                            </p>
                            <p className="text-xs text-green-700 font-semibold truncate">
                              {formatNewMessageCount(conv.unreadCount)}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-green-600 text-white text-xs font-bold shrink-0">
                          {conv.unreadCount}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    );
  }

  const { title, subtitle, initials, partner } = getConversationDisplay(
    conversation,
    currentUserId
  );
  const typingText = getTypingText(typingUsers, conversation.isGroup);

  const isPartnerOnline = conversation.isGroup
    ? conversation.participants.some(
        (p) => p.id !== currentUserId && onlineUserIds.has(p.id)
      )
    : Boolean(partner && onlineUserIds.has(partner.id));

  const isAdmin =
    conversation.isGroup && conversation.adminId === currentUserId;

  const headerSubtitle = conversation.isGroup
    ? conversation.participants.map((p) => p.name).join(", ")
    : isPartnerOnline
      ? "Online"
      : "Offline";

  const handleTimerChange = async (seconds: number) => {
    setBusyAction(true);
    try {
      await onSetDisappearing(conversation.id, seconds);
    } finally {
      setBusyAction(false);
    }
  };

  const handleClear = async () => {
    setMenuOpen(false);
    if (
      !window.confirm(
        "Clear all messages in this private chat for both users?"
      )
    ) {
      return;
    }
    setBusyAction(true);
    try {
      await onClearChat(conversation.id);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    if (
      !window.confirm(
        "Delete this private chat and all its messages permanently for both users?"
      )
    ) {
      return;
    }
    setBusyAction(true);
    try {
      await onDeleteChat(conversation.id);
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
      {/* Header */}
      <header className="px-4 py-3 bg-white border-b border-gray-200 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to chats"
            className="md:hidden p-1.5 -ml-1 text-gray-600 hover:bg-gray-100 rounded-lg cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="relative shrink-0">
            <div className="w-10 h-10 rounded-full bg-green-600 text-white flex items-center justify-center text-sm font-bold">
              {initials}
            </div>
            {isPartnerOnline && (
              <span
                title="Online"
                className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-green-500 ring-2 ring-white"
              />
            )}
          </div>

          <div className="min-w-0">
            <h2 className="text-sm font-bold text-gray-900 truncate">
              {title}
            </h2>
            {typingText ? (
              <p className="text-xs font-medium text-green-600 flex items-center gap-1 truncate">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                {typingText}
              </p>
            ) : (
              (headerSubtitle || subtitle) && (
                <p
                  className={`text-xs truncate ${
                    isPartnerOnline && !conversation.isGroup
                      ? "text-green-600 font-medium"
                      : "text-gray-500"
                  }`}
                >
                  {headerSubtitle || subtitle}
                </p>
              )
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAddMembers}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-700 bg-green-50 hover:bg-green-100 border border-green-200 px-3 py-1.5 rounded-xl transition cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add Members
            </button>
          )}

          {!conversation.isGroup && (
            <>
              <div
                title="Disappearing messages timer"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-medium ${
                  conversation.disappearingSeconds > 0
                    ? "bg-amber-50 border-amber-200 text-amber-800"
                    : "bg-gray-50 border-gray-200 text-gray-600"
                }`}
              >
                <Timer className="w-3.5 h-3.5 shrink-0" />
                <select
                  aria-label="Disappearing messages timer"
                  disabled={busyAction}
                  value={conversation.disappearingSeconds}
                  onChange={(e) => handleTimerChange(Number(e.target.value))}
                  className="bg-transparent focus:outline-none cursor-pointer"
                >
                  {DISAPPEARING_OPTIONS.map((opt) => (
                    <option key={opt.seconds} value={opt.seconds}>
                      {opt.seconds === 0 ? "Timer: Off" : opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label="Private chat actions"
                  className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-xl transition cursor-pointer"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-1.5 w-44 bg-white border border-gray-200 rounded-xl shadow-lg py-1 z-30 text-sm">
                    <button
                      type="button"
                      onClick={handleClear}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-left text-gray-700 hover:bg-gray-50 cursor-pointer"
                    >
                      <Eraser className="w-4 h-4 text-gray-500" />
                      Clear Chat
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-left text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete Chat
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {/* Disappearing Messages Banner */}
      {!conversation.isGroup && conversation.disappearingSeconds > 0 && (
        <div className="px-4 py-1.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 flex items-center justify-center gap-1.5 shrink-0">
          <Timer className="w-3.5 h-3.5" />
          <span>
            Disappearing messages are on: new messages vanish after{" "}
            <strong>
              {formatDurationLabel(conversation.disappearingSeconds)}
            </strong>
            .
          </span>
        </div>
      )}

      {/* Message List */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
      >
        {loadingMessages ? (
          <div className="h-full flex items-center justify-center text-gray-500 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading messages...
          </div>
        ) : (
          <>
            {hasMore && (
              <div className="flex justify-center pb-2">
                <button
                  type="button"
                  onClick={onLoadOlder}
                  disabled={loadingOlder}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700 bg-white border border-green-200 hover:bg-green-50 px-3 py-1.5 rounded-full shadow-xs transition cursor-pointer disabled:opacity-60"
                >
                  {loadingOlder ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Loading older...
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      Load older messages
                    </>
                  )}
                </button>
              </div>
            )}

            {messages.length === 0 && typingUsers.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-gray-400">
                No messages yet. Say hello!
              </div>
            ) : (
              <>
                {messages.map((msg) => {
                  const isOwn = msg.sender.id === currentUserId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isOwn ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[75%] rounded-2xl px-4 py-2.5 shadow-xs ${
                          isOwn
                            ? "bg-green-600 text-white rounded-br-sm"
                            : "bg-white text-gray-900 border border-gray-200 rounded-bl-sm"
                        }`}
                      >
                        {!isOwn && conversation.isGroup && (
                          <p className="text-[11px] font-semibold text-green-700 mb-0.5">
                            {msg.sender.name}
                          </p>
                        )}
                        {msg.imageUrl && (
                          <a
                            href={msg.imageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block mb-1.5"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={msg.imageUrl}
                              alt="Shared attachment"
                              className="max-h-64 w-auto rounded-xl object-cover border border-black/10"
                            />
                          </a>
                        )}
                        {msg.text && (
                          <p className="text-sm whitespace-pre-wrap break-words">
                            {msg.text}
                          </p>
                        )}
                        <div
                          className={`flex items-center justify-end gap-1 text-[10px] mt-1 ${
                            isOwn ? "text-green-100" : "text-gray-400"
                          }`}
                        >
                          {msg.expiresAt && (
                            <span title="Disappearing message">
                              <Timer className="w-3 h-3" />
                            </span>
                          )}
                          <span>{formatMessageTime(msg.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {typingUsers.length > 0 && (
                  <div className="flex justify-start">
                    <div className="max-w-[75%] rounded-2xl rounded-bl-sm px-4 py-3 bg-white border border-gray-200 shadow-xs">
                      {conversation.isGroup && (
                        <p className="text-[11px] font-semibold text-green-700 mb-1">
                          {typingUsers.map((u) => u.userName).join(", ")}
                        </p>
                      )}
                      <div className="flex items-center gap-1.5 h-3">
                        <span
                          className="w-2 h-2 rounded-full bg-gray-400 animate-bounce"
                          style={{ animationDelay: "0ms" }}
                        />
                        <span
                          className="w-2 h-2 rounded-full bg-gray-400 animate-bounce"
                          style={{ animationDelay: "150ms" }}
                        />
                        <span
                          className="w-2 h-2 rounded-full bg-gray-400 animate-bounce"
                          style={{ animationDelay: "300ms" }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
