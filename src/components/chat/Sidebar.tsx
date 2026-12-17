"use client";

import React, { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import {
  Bell,
  BellOff,
  Loader2,
  LogOut,
  MessageCircle,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  formatMessageTime,
  getConversationDisplay,
  getInitials,
} from "@/lib/chat-display";
import { formatNewMessageCount } from "@/lib/notifications";
import type { ChatConversation, ChatUser, TypingUser } from "@/types/chat";

interface SidebarProps {
  currentUser: ChatUser;
  conversations: ChatConversation[];
  activeConversationId: string | null;
  loadingConversations: boolean;
  socketConnected: boolean;
  onlineUserIds: Set<string>;
  typingByConversation?: Record<string, TypingUser[]>;
  notificationsEnabled?: boolean;
  notificationPermission?: NotificationPermission | "unsupported";
  onToggleNotifications?: () => void;
  onSelectConversation: (conversationId: string) => void;
  onStartConversation: (recipientId: string) => Promise<void>;
  onOpenCreateGroup: () => void;
}

export default function Sidebar({
  currentUser,
  conversations,
  activeConversationId,
  loadingConversations,
  socketConnected,
  onlineUserIds,
  typingByConversation = {},
  notificationsEnabled = true,
  notificationPermission = "default",
  onToggleNotifications,
  onSelectConversation,
  onStartConversation,
  onOpenCreateGroup,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<ChatUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [startingUserId, setStartingUserId] = useState<string | null>(null);

  const totalUnread = conversations.reduce(
    (sum, conv) => sum + (conv.unreadCount ?? 0),
    0
  );

  useEffect(() => {
    if (!searchOpen) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/users?q=${encodeURIComponent(query.trim())}`
        );
        if (res.ok && !cancelled) {
          const data = await res.json();
          setSearchResults(data.users ?? []);
        }
      } catch (err) {
        console.error("User search failed:", err);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, searchOpen]);

  const handlePickUser = async (userId: string) => {
    setStartingUserId(userId);
    try {
      await onStartConversation(userId);
      setQuery("");
      setSearchOpen(false);
    } finally {
      setStartingUserId(null);
    }
  };

  return (
    <aside className="flex flex-col h-full bg-white border-r border-gray-200">
      {/* Top User Bar */}
      <div className="px-4 py-3.5 border-b border-gray-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-full bg-green-600 text-white flex items-center justify-center text-sm font-semibold shrink-0">
            {getInitials(currentUser.name)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-semibold text-gray-900 truncate">
                {currentUser.name}
              </p>
              <span
                title={socketConnected ? "Socket connected" : "Socket offline"}
                className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                  socketConnected
                    ? "bg-green-100 text-green-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    socketConnected ? "bg-green-500" : "bg-amber-500"
                  }`}
                />
                {socketConnected ? "Live" : "Offline"}
              </span>
            </div>
            <p className="text-xs text-gray-500 truncate">{currentUser.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleNotifications && (
            <button
              type="button"
              onClick={onToggleNotifications}
              title={
                notificationsEnabled
                  ? notificationPermission === "granted"
                    ? "Notifications on"
                    : "Sound on (click to allow desktop alerts)"
                  : "Notifications muted"
              }
              className={`p-2 rounded-lg transition cursor-pointer ${
                notificationsEnabled
                  ? "text-green-700 bg-green-50 hover:bg-green-100"
                  : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              }`}
            >
              {notificationsEnabled ? (
                <Bell className="w-4 h-4" />
              ) : (
                <BellOff className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            title="Sign out"
            className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* User Search */}
      <div className="p-3 border-b border-gray-100">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchOpen(true);
              setQuery(e.target.value);
            }}
            placeholder="Search users to start a chat..."
            className="w-full pl-9 pr-8 py-2 text-sm bg-gray-100 border border-transparent focus:bg-white focus:border-green-500 rounded-xl focus:outline-none text-gray-900"
          />
          {(searchOpen || query) && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSearchOpen(false);
              }}
              aria-label="Close user search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* List Body: Search Results OR Conversations */}
      <div className="flex-1 overflow-y-auto">
        {searchOpen ? (
          <div className="p-2">
            <p className="px-2 py-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400">
              People
            </p>
            {searching ? (
              <div className="flex items-center justify-center py-8 text-gray-500 text-sm gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Searching...
              </div>
            ) : searchResults.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-gray-500">
                No other users found.
              </p>
            ) : (
              <ul className="space-y-1">
                {searchResults.map((user) => {
                  const isOnline = onlineUserIds.has(user.id);
                  return (
                    <li key={user.id}>
                      <button
                        type="button"
                        disabled={startingUserId === user.id}
                        onClick={() => handlePickUser(user.id)}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-green-50 text-left transition cursor-pointer disabled:opacity-60"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-bold">
                              {getInitials(user.name)}
                            </div>
                            {isOnline && (
                              <span
                                title="Online"
                                className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-green-500 ring-2 ring-white"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {user.name}
                            </p>
                            <p className="text-xs text-gray-500 truncate">
                              {user.email}
                            </p>
                          </div>
                        </div>
                        {startingUserId === user.id ? (
                          <Loader2 className="w-4 h-4 animate-spin text-green-600 shrink-0" />
                        ) : (
                          <UserPlus className="w-4 h-4 text-green-600 shrink-0" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <div className="p-2">
            <div className="px-2 py-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Chats
                </p>
                {totalUnread > 0 && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-green-600 text-white text-[10px] font-bold truncate">
                    {formatNewMessageCount(totalUnread)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onOpenCreateGroup}
                  className="inline-flex items-center gap-1 text-xs font-medium text-green-700 hover:underline cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  + Group
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="text-xs font-medium text-green-700 hover:underline cursor-pointer"
                >
                  + New Chat
                </button>
              </div>
            </div>

            {loadingConversations ? (
              <div className="flex items-center justify-center py-10 text-gray-500 text-sm gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading chats...
              </div>
            ) : conversations.length === 0 ? (
              <div className="px-4 py-10 text-center space-y-2">
                <MessageCircle className="w-8 h-8 text-gray-300 mx-auto" />
                <p className="text-sm text-gray-500">No conversations yet.</p>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="text-xs font-semibold text-green-700 hover:underline cursor-pointer"
                >
                  Find someone to chat with
                </button>
              </div>
            ) : (
              <ul className="space-y-1">
                {conversations.map((conv) => {
                  const { title, initials, partner } = getConversationDisplay(
                    conv,
                    currentUser.id
                  );
                  const isActive = conv.id === activeConversationId;
                  const isOnline = conv.isGroup
                    ? conv.participants.some(
                        (p) =>
                          p.id !== currentUser.id && onlineUserIds.has(p.id)
                      )
                    : Boolean(partner && onlineUserIds.has(partner.id));
                  const typingUsers = typingByConversation[conv.id] ?? [];
                  const isTyping = typingUsers.length > 0;
                  const unreadCount = conv.unreadCount ?? 0;
                  const preview = conv.lastMessage?.text
                    ? conv.lastMessage.text
                    : conv.lastMessage?.imageUrl
                      ? "Sent an image"
                      : "No messages yet";

                  const typingText =
                    conv.isGroup && typingUsers.length === 1
                      ? `${typingUsers[0].userName} is typing...`
                      : "typing...";

                  return (
                    <li key={conv.id}>
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conv.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition cursor-pointer ${
                          isActive
                            ? "bg-green-50 border border-green-200"
                            : "hover:bg-gray-50 border border-transparent"
                        }`}
                      >
                        <div className="relative shrink-0">
                          <div className="w-10 h-10 rounded-full bg-green-100 text-green-800 flex items-center justify-center text-sm font-bold">
                            {initials}
                          </div>
                          {isOnline && (
                            <span
                              title="Online"
                              className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-green-500 ring-2 ring-white"
                            />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-gray-900 truncate">
                              {title}
                            </p>
                            {conv.lastMessage?.createdAt && (
                              <span
                                className={`text-[11px] shrink-0 ${
                                  unreadCount > 0
                                    ? "text-green-600 font-semibold"
                                    : "text-gray-400"
                                }`}
                              >
                                {formatMessageTime(conv.lastMessage.createdAt)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            {isTyping ? (
                              <p className="text-xs font-medium text-green-600 italic truncate flex items-center gap-1">
                                <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse shrink-0" />
                                {typingText}
                              </p>
                            ) : (
                              <p
                                className={`text-xs truncate ${
                                  unreadCount > 0
                                    ? "text-gray-900 font-medium"
                                    : "text-gray-500"
                                }`}
                              >
                                {preview}
                              </p>
                            )}
                            {unreadCount > 0 && (
                              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-green-600 text-white text-[10px] font-bold shrink-0">
                                {unreadCount > 99 ? "99+" : unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
