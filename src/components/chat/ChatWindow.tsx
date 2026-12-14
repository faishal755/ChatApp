"use client";

import React, { useEffect, useRef } from "react";
import { ArrowLeft, ChevronUp, Loader2, MessageCircle } from "lucide-react";
import {
  formatMessageTime,
  getConversationDisplay,
} from "@/lib/chat-display";
import type { ChatConversation, ChatMessage, TypingUser } from "@/types/chat";

interface ChatWindowProps {
  currentUserId: string;
  conversation: ChatConversation | null;
  messages: ChatMessage[];
  typingUsers?: TypingUser[];
  loadingMessages: boolean;
  loadingOlder: boolean;
  hasMore: boolean;
  onLoadOlder: () => void;
  onBackMobile: () => void;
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
  messages,
  typingUsers = [],
  loadingMessages,
  loadingOlder,
  hasMore,
  onLoadOlder,
  onBackMobile,
}: ChatWindowProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);
  const lastConversationIdRef = useRef<string | null>(null);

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
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-gray-50 text-center p-8">
        <div className="w-16 h-16 rounded-2xl bg-green-100 text-green-600 flex items-center justify-center mb-4">
          <MessageCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-gray-900">
          Select a conversation
        </h2>
        <p className="text-sm text-gray-500 max-w-sm mt-1">
          Pick an existing chat from the sidebar or search for another user to
          start messaging.
        </p>
      </div>
    );
  }

  const { title, subtitle, initials } = getConversationDisplay(
    conversation,
    currentUserId
  );
  const typingText = getTypingText(typingUsers, conversation.isGroup);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
      {/* Header */}
      <header className="px-4 py-3 bg-white border-b border-gray-200 flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onBackMobile}
          aria-label="Back to chats"
          className="md:hidden p-1.5 -ml-1 text-gray-600 hover:bg-gray-100 rounded-lg cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="w-10 h-10 rounded-full bg-green-600 text-white flex items-center justify-center text-sm font-bold shrink-0">
          {initials}
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-gray-900 truncate">{title}</h2>
          {typingText ? (
            <p className="text-xs font-medium text-green-600 flex items-center gap-1 truncate">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              {typingText}
            </p>
          ) : (
            subtitle && (
              <p className="text-xs text-gray-500 truncate">{subtitle}</p>
            )
          )}
        </div>
      </header>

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
                        {msg.text && (
                          <p className="text-sm whitespace-pre-wrap break-words">
                            {msg.text}
                          </p>
                        )}
                        <p
                          className={`text-[10px] mt-1 text-right ${
                            isOwn ? "text-green-100" : "text-gray-400"
                          }`}
                        >
                          {formatMessageTime(msg.createdAt)}
                        </p>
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
