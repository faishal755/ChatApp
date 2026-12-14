"use client";

import React, { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { MessageCircle, X } from "lucide-react";
import Sidebar from "@/components/chat/Sidebar";
import ChatWindow from "@/components/chat/ChatWindow";
import MessageInput from "@/components/chat/MessageInput";
import { createChatSocket } from "@/lib/socket";
import {
  getNotificationPermission,
  playNotificationSound,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from "@/lib/notifications";
import type {
  ChatConversation,
  ChatMessage,
  ChatUser,
  TypingUser,
} from "@/types/chat";

interface ChatShellProps {
  currentUser: ChatUser;
}

interface ToastData {
  id: string;
  conversationId: string;
  senderName: string;
  preview: string;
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
  const [socketConnected, setSocketConnected] = useState(false);
  const [error, setError] = useState("");

  const [typingByConversation, setTypingByConversation] = useState<
    Record<string, TypingUser[]>
  >({});
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [toast, setToast] = useState<ToastData | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const activeChatRef = useRef<string | null>(null);
  const conversationsRef = useRef<ChatConversation[]>([]);
  const notifEnabledRef = useRef(true);
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {}
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const latestRef = useRef<{
    onMessage: (msg: ChatMessage) => void;
    onTyping: (data: {
      conversationId: string;
      userId: string;
      userName: string;
    }) => void;
    onStopTyping: (data: { conversationId: string; userId: string }) => void;
    onRead: (data: { conversationId: string; userId: string }) => void;
    onFocusRead: () => void;
  }>({
    onMessage: () => {},
    onTyping: () => {},
    onStopTyping: () => {},
    onRead: () => {},
    onFocusRead: () => {},
  });

  useEffect(() => {
    activeChatRef.current = activeConversationId;
    conversationsRef.current = conversations;
    notifEnabledRef.current = notificationsEnabled;
  }, [activeConversationId, conversations, notificationsEnabled]);

  useEffect(() => {
    const t = setTimeout(() => {
      setNotificationPermission(getNotificationPermission());
      try {
        if (localStorage.getItem("chat-notifications-enabled") === "false") {
          setNotificationsEnabled(false);
        }
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const totalUnread = conversations.reduce(
      (sum, c) => sum + (c.unreadCount || 0),
      0
    );
    document.title = totalUnread > 0 ? `(${totalUnread}) ChatApp` : "ChatApp";
    return () => {
      document.title = "ChatApp";
    };
  }, [conversations]);

  function removeTypingUser(conversationId: string, userId: string) {
    const key = `${conversationId}:${userId}`;
    if (typingTimersRef.current[key]) {
      clearTimeout(typingTimersRef.current[key]);
      delete typingTimersRef.current[key];
    }

    setTypingByConversation((prev) => {
      const list = prev[conversationId];
      if (!list || !list.some((u) => u.userId === userId)) return prev;
      const updated = list.filter((u) => u.userId !== userId);
      if (updated.length === 0) {
        const copy = { ...prev };
        delete copy[conversationId];
        return copy;
      }
      return { ...prev, [conversationId]: updated };
    });
  }

  function handleUserTyping(data: {
    conversationId: string;
    userId: string;
    userName: string;
  }) {
    if (!data?.conversationId || !data?.userId) return;
    if (data.userId === currentUser.id) return;

    const key = `${data.conversationId}:${data.userId}`;
    if (typingTimersRef.current[key]) {
      clearTimeout(typingTimersRef.current[key]);
    }
    typingTimersRef.current[key] = setTimeout(() => {
      removeTypingUser(data.conversationId, data.userId);
    }, 4500);

    setTypingByConversation((prev) => {
      const list = prev[data.conversationId] ?? [];
      if (list.some((u) => u.userId === data.userId)) return prev;
      return {
        ...prev,
        [data.conversationId]: [
          ...list,
          { userId: data.userId, userName: data.userName || "Someone" },
        ],
      };
    });
  }

  function handleReadEvent(data: { conversationId: string; userId: string }) {
    if (data?.userId === currentUser.id && data?.conversationId) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === data.conversationId ? { ...c, unreadCount: 0 } : c
        )
      );
    }
  }

  function handleFocusRead() {
    if (document.hidden) return;
    const activeId = activeChatRef.current;
    if (!activeId) return;
    const conv = conversationsRef.current.find((c) => c.id === activeId);
    if (conv && conv.unreadCount > 0) {
      markChatRead(activeId);
    }
  }

  function markChatRead(conversationId: string) {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId && c.unreadCount !== 0
          ? { ...c, unreadCount: 0 }
          : c
      )
    );

    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("mark-read", { conversationId });
    } else {
      fetch("/api/conversations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId }),
      }).catch(() => {});
    }
  }

  async function loadConversations() {
    try {
      const res = await fetch("/api/conversations");
      if (!res.ok) throw new Error("Failed to load conversations");
      const data = await res.json();
      setConversations(data.conversations ?? []);
    } catch (err) {
      console.error(err);
      setError("Could not load conversations.");
    } finally {
      setLoadingConversations(false);
    }
  }

  async function loadMessages(conversationId: string) {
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
  }

  function handleSelectConversation(conversationId: string) {
    setActiveConversationId(conversationId);
    setToast((prev) =>
      prev?.conversationId === conversationId ? null : prev
    );
    socketRef.current?.emit("join-conversation", conversationId);
    markChatRead(conversationId);
    loadMessages(conversationId);
  }

  function openToast(msg: ChatMessage) {
    const preview = msg.text || (msg.imageUrl ? "Sent an image" : "New message");
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);

    setToast({
      id: msg.id,
      conversationId: msg.conversationId,
      senderName: msg.sender.name,
      preview,
    });
    toastTimerRef.current = setTimeout(() => setToast(null), 4500);
  }

  function notifyNewMessage(msg: ChatMessage) {
    if (notifiedIdsRef.current.has(msg.id)) return;
    notifiedIdsRef.current.add(msg.id);

    const preview = msg.text || (msg.imageUrl ? "Sent an image" : "New message");
    const isOtherChat = msg.conversationId !== activeChatRef.current;

    if (isOtherChat) {
      openToast(msg);
    }
    if (!notifEnabledRef.current) return;

    playNotificationSound();
    if (typeof document !== "undefined" && (document.hidden || isOtherChat)) {
      showBrowserNotification(
        msg.sender.name,
        preview,
        msg.conversationId,
        () => handleSelectConversation(msg.conversationId)
      );
    }
  }

  function addMessageToUI(newMsg: ChatMessage) {
    removeTypingUser(newMsg.conversationId, newMsg.sender.id);

    if (newMsg.conversationId === activeChatRef.current) {
      setMessages((prev) =>
        prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]
      );
    }

    const fromOther = newMsg.sender.id !== currentUser.id;
    const isViewing =
      newMsg.conversationId === activeChatRef.current &&
      typeof document !== "undefined" &&
      !document.hidden;

    if (fromOther) {
      if (isViewing) {
        markChatRead(newMsg.conversationId);
      } else {
        notifyNewMessage(newMsg);
      }
    }

    const exists = conversationsRef.current.some(
      (c) => c.id === newMsg.conversationId
    );
    if (!exists) {
      loadConversations();
      return;
    }

    setConversations((prev) => {
      const updated = prev.map((conv) => {
        if (conv.id !== newMsg.conversationId) return conv;
        return {
          ...conv,
          lastMessage: {
            id: newMsg.id,
            text: newMsg.text,
            imageUrl: newMsg.imageUrl,
            senderName: newMsg.sender.name,
            createdAt: newMsg.createdAt,
          },
          unreadCount:
            !fromOther || isViewing ? 0 : (conv.unreadCount ?? 0) + 1,
          updatedAt: newMsg.createdAt,
        };
      });

      return updated.sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    });
  }

  useEffect(() => {
    latestRef.current = {
      onMessage: addMessageToUI,
      onTyping: handleUserTyping,
      onStopTyping: (data) => {
        if (data?.conversationId && data?.userId) {
          removeTypingUser(data.conversationId, data.userId);
        }
      },
      onRead: handleReadEvent,
      onFocusRead: handleFocusRead,
    };
  });

  useEffect(() => {
    const onFocus = () => latestRef.current.onFocusRead();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    let socket: Socket | null = null;
    let refreshingToken = false;

    async function loadChats() {
      try {
        const res = await fetch("/api/conversations");
        if (res.ok && isMounted) {
          const data = await res.json();
          setConversations(data.conversations ?? []);
        } else if (!res.ok && isMounted) {
          setError("Could not load conversations.");
        }
      } catch (err) {
        console.error(err);
        if (isMounted) setError("Could not load conversations.");
      } finally {
        if (isMounted) setLoadingConversations(false);
      }
    }

    async function connectSocket() {
      try {
        const res = await fetch("/api/socket-token");
        if (!res.ok) return;
        const { token, socketUrl } = await res.json();
        if (!isMounted || !token || !socketUrl) return;

        socket = createChatSocket(socketUrl, token);
        socketRef.current = socket;

        socket.on("connect", () => {
          if (!isMounted) return;
          setSocketConnected(true);
          if (activeChatRef.current) {
            socket?.emit("join-conversation", activeChatRef.current);
          }
        });

        socket.on("disconnect", () => {
          if (isMounted) setSocketConnected(false);
        });

        socket.on("connect_error", async (err) => {
          console.warn("Socket connect_error:", err?.message || err);
          if (!isMounted) return;
          setSocketConnected(false);

          if (
            err?.message?.includes("Unauthorized") &&
            !refreshingToken &&
            socket
          ) {
            refreshingToken = true;
            try {
              const tokenRes = await fetch("/api/socket-token");
              if (tokenRes.ok && isMounted) {
                const { token: newToken } = await tokenRes.json();
                if (newToken) {
                  (socket.auth as { token: string }).token = newToken;
                  socket.connect();
                }
              }
            } finally {
              refreshingToken = false;
            }
          }
        });

        socket.on("new-message", (msg: ChatMessage) =>
          latestRef.current.onMessage(msg)
        );
        socket.on("user-typing", (data) => latestRef.current.onTyping(data));
        socket.on("user-stop-typing", (data) =>
          latestRef.current.onStopTyping(data)
        );
        socket.on("conversation-read", (data) =>
          latestRef.current.onRead(data)
        );

        socket.connect();
      } catch (err) {
        console.error("Failed to connect socket:", err);
      }
    }

    loadChats();
    connectSocket();

    const timers = typingTimersRef.current;
    return () => {
      isMounted = false;
      Object.values(timers).forEach((t) => clearTimeout(t));
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (socket) {
        socket.removeAllListeners();
        socket.disconnect();
      }
      socketRef.current = null;
    };
  }, []);

  async function handleToggleNotifications() {
    if (!notificationsEnabled) {
      setNotificationsEnabled(true);
      try {
        localStorage.setItem("chat-notifications-enabled", "true");
      } catch {}
      const perm = await requestBrowserNotificationPermission();
      setNotificationPermission(perm);
      playNotificationSound();
      return;
    }

    if (notificationPermission === "default") {
      const perm = await requestBrowserNotificationPermission();
      setNotificationPermission(perm);
      if (perm === "granted") {
        playNotificationSound();
        return;
      }
    }

    setNotificationsEnabled(false);
    try {
      localStorage.setItem("chat-notifications-enabled", "false");
    } catch {}
  }

  function handleTypingChange(isTyping: boolean) {
    const socket = socketRef.current;
    if (!socket?.connected || !activeConversationId) return;
    socket.emit(isTyping ? "typing" : "stop-typing", {
      conversationId: activeConversationId,
    });
  }

  async function handleStartConversation(recipientId: string) {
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

    setConversations((prev) =>
      prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]
    );
    handleSelectConversation(conv.id);
  }

  async function handleLoadOlder() {
    if (!activeConversationId || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/messages?conversationId=${encodeURIComponent(activeConversationId)}&cursor=${encodeURIComponent(nextCursor)}&limit=20`
      );
      if (!res.ok) throw new Error("Failed to load older messages");
      const data = await res.json();
      setMessages((prev) => [...(data.messages ?? []), ...prev]);
      setHasMore(Boolean(data.hasMore));
      setNextCursor(data.nextCursor ?? null);
    } catch (err) {
      console.error(err);
      setError("Could not load older messages.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSendMessage(text: string) {
    if (!activeConversationId) return;
    setSending(true);
    setError("");

    const socket = socketRef.current;

    if (socket?.connected) {
      socket.emit(
        "send-message",
        { conversationId: activeConversationId, text },
        (ack?: { ok: boolean; message?: ChatMessage }) => {
          setSending(false);
          if (ack?.ok && ack.message) {
            addMessageToUI(ack.message);
          } else {
            setError("Message failed to send.");
          }
        }
      );
      return;
    }

    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: activeConversationId, text }),
      });
      if (!res.ok) throw new Error("Failed to send message");
      const data = await res.json();
      addMessageToUI(data.message);
    } catch (err) {
      console.error(err);
      setError("Message failed to send.");
    } finally {
      setSending(false);
    }
  }

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? null;
  const activeTypingUsers = activeConversationId
    ? (typingByConversation[activeConversationId] ?? [])
    : [];

  return (
    <div className="h-screen flex bg-gray-100 overflow-hidden relative">
      {toast && (
        <div className="fixed top-4 right-4 z-50 max-w-xs w-[calc(100%-2rem)] bg-white border border-green-200 shadow-lg rounded-2xl p-3 flex items-start gap-3">
          <div className="w-8 h-8 rounded-full bg-green-100 text-green-700 flex items-center justify-center shrink-0 mt-0.5">
            <MessageCircle className="w-4 h-4" />
          </div>
          <button
            type="button"
            onClick={() => handleSelectConversation(toast.conversationId)}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <p className="text-xs font-bold text-gray-900 truncate">
              {toast.senderName}
            </p>
            <p className="text-xs text-gray-600 truncate mt-0.5">
              {toast.preview}
            </p>
            <p className="text-[10px] font-medium text-green-700 mt-1">
              Click to open chat
            </p>
          </button>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-gray-400 hover:text-gray-600 p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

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
          socketConnected={socketConnected}
          typingByConversation={typingByConversation}
          notificationsEnabled={notificationsEnabled}
          notificationPermission={notificationPermission}
          onToggleNotifications={handleToggleNotifications}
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
          typingUsers={activeTypingUsers}
          loadingMessages={loadingMessages}
          loadingOlder={loadingOlder}
          hasMore={hasMore}
          onLoadOlder={handleLoadOlder}
          onBackMobile={() => setActiveConversationId(null)}
        />

        {activeConversation && (
          <MessageInput
            key={activeConversation.id}
            disabled={!activeConversation}
            sending={sending}
            onSend={handleSendMessage}
            onTypingChange={handleTypingChange}
          />
        )}
      </main>
    </div>
  );
}
