"use client";

import React, { useCallback, useEffect, useState } from "react";
import Sidebar from "@/components/chat/Sidebar";
import ChatWindow from "@/components/chat/ChatWindow";
import MessageInput from "@/components/chat/MessageInput";
import type { ChatConversation, ChatMessage, ChatUser } from "@/types/chat";

interface ChatShellProps {
  currentUser: ChatUser;
}

export default function ChatShell({ currentUser }: ChatShellProps) {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadInitialConversations() {
      try {
        const res = await fetch("/api/conversations");
        if (!res.ok) throw new Error("Failed to load conversations");
        const data = await res.json();
        if (active) {
          setConversations(data.conversations ?? []);
        }
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load conversations.");
      } finally {
        if (active) setLoadingConversations(false);
      }
    }

    loadInitialConversations();
    return () => {
      active = false;
    };
  }, []);

  const loadMessages = useCallback(async (conversationId: string) => {
    setLoadingMessages(true);
    setError("");
    try {
      const res = await fetch(
        `/api/messages?conversationId=${encodeURIComponent(conversationId)}&limit=20`
      );
      if (!res.ok) throw new Error("Failed to load messages");
      const data = await res.json();
      setMessages(data.messages ?? []);
      setHasMore(Boolean(data.hasMore));
      setNextCursor(data.nextCursor ?? null);
    } catch (err) {
      console.error(err);
      setError("Could not load message history.");
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  const handleSelectConversation = useCallback(
    (conversationId: string) => {
      setActiveConversationId(conversationId);
      loadMessages(conversationId);
    },
    [loadMessages]
  );

  const handleStartConversation = useCallback(
    async (recipientId: string) => {
      setError("");
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId }),
      });

      if (!res.ok) {
        setError("Could not start conversation.");
        return;
      }

      const data = await res.json();
      const conv: ChatConversation = data.conversation;

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conv.id);
        return exists ? prev : [conv, ...prev];
      });
      handleSelectConversation(conv.id);
    },
    [handleSelectConversation]
  );

  const handleLoadOlder = useCallback(async () => {
    if (!activeConversationId || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/messages?conversationId=${encodeURIComponent(activeConversationId)}&cursor=${encodeURIComponent(nextCursor)}&limit=20`
      );
      if (!res.ok) throw new Error("Failed to load older messages");
      const data = await res.json();
      const older: ChatMessage[] = data.messages ?? [];
      setMessages((prev) => [...older, ...prev]);
      setHasMore(Boolean(data.hasMore));
      setNextCursor(data.nextCursor ?? null);
    } catch (err) {
      console.error(err);
      setError("Could not load older messages.");
    } finally {
      setLoadingOlder(false);
    }
  }, [activeConversationId, nextCursor, loadingOlder]);

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!activeConversationId) return;
      setSending(true);
      setError("");
      try {
        const res = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: activeConversationId,
            text,
          }),
        });

        if (!res.ok) throw new Error("Failed to send message");
        const data = await res.json();
        const savedMessage: ChatMessage = data.message;

        setMessages((prev) => [...prev, savedMessage]);
        setConversations((prev) => {
          const updated = prev.map((conv) =>
            conv.id === activeConversationId
              ? {
                  ...conv,
                  lastMessage: {
                    id: savedMessage.id,
                    text: savedMessage.text,
                    imageUrl: savedMessage.imageUrl,
                    senderName: savedMessage.sender.name,
                    createdAt: savedMessage.createdAt,
                  },
                  updatedAt: savedMessage.createdAt,
                }
              : conv
          );
          return updated.sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
        });
      } catch (err) {
        console.error(err);
        setError("Message failed to send.");
      } finally {
        setSending(false);
      }
    },
    [activeConversationId]
  );

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? null;

  return (
    <div className="h-screen flex bg-gray-100 overflow-hidden">
      <div
        className={`w-full md:w-80 lg:w-96 shrink-0 h-full ${
          activeConversationId ? "hidden md:block" : "block"
        }`}
      >
        <Sidebar
          currentUser={currentUser}
          conversations={conversations}
          activeConversationId={activeConversationId}
          loadingConversations={loadingConversations}
          onSelectConversation={handleSelectConversation}
          onStartConversation={handleStartConversation}
        />
      </div>

      <main
        className={`flex-1 flex flex-col min-w-0 h-full ${
          activeConversationId ? "flex" : "hidden md:flex"
        }`}
      >
        {error && (
          <div className="bg-red-50 border-b border-red-200 px-4 py-2 text-xs text-red-700 flex items-center justify-between">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              className="font-semibold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <ChatWindow
          currentUserId={currentUser.id}
          conversation={activeConversation}
          messages={messages}
          loadingMessages={loadingMessages}
          loadingOlder={loadingOlder}
          hasMore={hasMore}
          onLoadOlder={handleLoadOlder}
          onBackMobile={() => setActiveConversationId(null)}
        />

        {activeConversation && (
          <MessageInput
            disabled={!activeConversation}
            sending={sending}
            onSend={handleSendMessage}
          />
        )}
      </main>
    </div>
  );
}
