"use client";

import React, { useState } from "react";
import { Loader2, SendHorizontal } from "lucide-react";

interface MessageInputProps {
  disabled: boolean;
  sending: boolean;
  onSend: (text: string) => Promise<void>;
}

export default function MessageInput({
  disabled,
  sending,
  onSend,
}: MessageInputProps) {
  const [text, setText] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled || sending) return;

    setText("");
    await onSend(trimmed);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="px-4 py-3 bg-white border-t border-gray-200 flex items-center gap-2 shrink-0"
    >
      <input
        type="text"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          disabled ? "Select a chat to write a message..." : "Type a message..."
        }
        className="flex-1 px-4 py-2.5 text-sm bg-gray-100 border border-transparent focus:bg-white focus:border-green-500 rounded-full focus:outline-none text-gray-900 disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={disabled || sending || !text.trim()}
        aria-label="Send message"
        className="w-10 h-10 rounded-full bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white flex items-center justify-center transition cursor-pointer shrink-0"
      >
        {sending ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <SendHorizontal className="w-4 h-4" />
        )}
      </button>
    </form>
  );
}
