"use client";

import React, { useEffect, useState } from "react";
import { Check, Loader2, Search, Users, X } from "lucide-react";
import { getInitials } from "@/lib/chat-display";
import type { ChatConversation, ChatUser } from "@/types/chat";

interface GroupModalProps {
  mode: "create" | "add-members";
  existingConversation?: ChatConversation | null;
  onClose: () => void;
  onCreateGroup: (name: string, memberIds: string[]) => Promise<void>;
  onAddMembers: (conversationId: string, memberIds: string[]) => Promise<void>;
}

export default function GroupModal({
  mode,
  existingConversation,
  onClose,
  onCreateGroup,
  onAddMembers,
}: GroupModalProps) {
  const [groupName, setGroupName] = useState("");
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const existingMemberIds = new Set(
      (existingConversation?.participants ?? []).map((p) => p.id)
    );
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingUsers(true);
      try {
        const res = await fetch(
          `/api/users?q=${encodeURIComponent(query.trim())}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = await res.json();
          const fetched: ChatUser[] = data.users ?? [];
          setUsers(
            mode === "add-members"
              ? fetched.filter((u) => !existingMemberIds.has(u.id))
              : fetched
          );
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          console.error("Failed to fetch users:", err);
        }
      } finally {
        setLoadingUsers(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, mode, existingConversation]);

  const toggleUser = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (mode === "create" && !groupName.trim()) {
      setError("Please enter a group name.");
      return;
    }

    if (selectedIds.length === 0) {
      setError("Please select at least one user.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "create") {
        await onCreateGroup(groupName.trim(), selectedIds);
      } else if (existingConversation) {
        await onAddMembers(existingConversation.id, selectedIds);
      }
      onClose();
    } catch (err) {
      setError((err as Error).message || "Action failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden text-gray-900">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-green-600" />
            <h2 className="text-base font-bold">
              {mode === "create"
                ? "Create Group Chat"
                : `Add Members to ${existingConversation?.name || "Group"}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-gray-400 hover:text-gray-600 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {mode === "create" && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Group Name
              </label>
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g. Project Team"
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              {mode === "create"
                ? `Select Members (${selectedIds.length} selected)`
                : `Select New Members (${selectedIds.length} selected)`}
            </label>
            <div className="relative mb-2">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search users..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-gray-100 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>

            <div className="max-h-56 overflow-y-auto border border-gray-200 rounded-xl divide-y divide-gray-100">
              {loadingUsers ? (
                <div className="flex items-center justify-center py-8 text-xs text-gray-500 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading users...
                </div>
              ) : users.length === 0 ? (
                <p className="py-6 text-center text-xs text-gray-500">
                  No users available to add.
                </p>
              ) : (
                users.map((user) => {
                  const isSelected = selectedIds.includes(user.id);
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => toggleUser(user.id)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left transition cursor-pointer ${
                        isSelected ? "bg-green-50" : "hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-bold shrink-0">
                          {getInitials(user.name)}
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

                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? "bg-green-600 border-green-600 text-white"
                            : "border-gray-300"
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || selectedIds.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white rounded-xl cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === "create" ? "Create Group" : "Add Selected"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
