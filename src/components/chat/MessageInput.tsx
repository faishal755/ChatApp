"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, SendHorizontal } from "lucide-react";

interface MessageInputProps {
  disabled: boolean;
  sending: boolean;
  onSend: (text: string) => Promise<void>;
  onTypingChange?: (isTyping: boolean) => void;
}

export default function MessageInput({
  disabled,
  sending,
  onSend,
  onTypingChange,
}: MessageInputProps) {
  const [text, setText] = useState("");
  const typingRef = useRef(false);
  const lastEmitRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function stopTyping() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (typingRef.current) {
      typingRef.current = false;
      onTypingChange?.(false);
    }
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (typingRef.current) {
        typingRef.current = false;
        onTypingChange?.(false);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (value: string) => {
    setText(value);

    if (disabled || !value.trim()) {
      stopTyping();
      return;
    }

    const now = Date.now();
    if (!typingRef.current || now - lastEmitRef.current > 2000) {
      typingRef.current = true;
      lastEmitRef.current = now;
      onTypingChange?.(true);
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      stopTyping();
    }, 2200);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled || sending) return;

    stopTyping();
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
        onChange={(e) => handleChange(e.target.value)}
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
