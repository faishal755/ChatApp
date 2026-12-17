"use client";

import React, { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, SendHorizontal, X } from "lucide-react";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

interface MessageInputProps {
  disabled: boolean;
  sending: boolean;
  onSend: (payload: { text: string; imageUrl?: string }) => Promise<void>;
  onTypingChange?: (isTyping: boolean) => void;
}

export default function MessageInput({
  disabled,
  sending,
  onSend,
  onTypingChange,
}: MessageInputProps) {
  const [text, setText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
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
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearSelectedFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setUploadError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError("");
    if (file.size > MAX_FILE_BYTES) {
      setUploadError("Image must be 5 MB or smaller.");
      e.target.value = "";
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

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
    if ((!trimmed && !selectedFile) || disabled || sending || uploading) return;

    stopTyping();
    setUploadError("");

    let imageUrl = "";
    if (selectedFile) {
      setUploading(true);
      try {
        const formData = new FormData();
        formData.append("file", selectedFile);
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          setUploadError(data.message || "Image upload failed");
          return;
        }
        imageUrl = data.imageUrl;
      } catch {
        setUploadError("Image upload failed");
        return;
      } finally {
        setUploading(false);
      }
    }

    setText("");
    clearSelectedFile();
    await onSend({ text: trimmed, imageUrl });
  };

  const busy = sending || uploading;

  return (
    <div className="bg-white border-t border-gray-200 shrink-0">
      {uploadError && (
        <div className="px-4 pt-2 text-xs text-red-600">{uploadError}</div>
      )}

      {previewUrl && (
        <div className="px-4 pt-3 flex items-center gap-3">
          <div className="relative inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Upload preview"
              className="h-20 w-auto rounded-xl border border-gray-200 object-cover"
            />
            <button
              type="button"
              onClick={clearSelectedFile}
              aria-label="Remove selected image"
              className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-gray-900 text-white flex items-center justify-center shadow cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="px-4 py-3 flex items-center gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => fileInputRef.current?.click()}
          title="Attach image"
          aria-label="Attach image"
          className="w-10 h-10 rounded-full text-gray-500 hover:text-green-700 hover:bg-green-50 flex items-center justify-center transition cursor-pointer disabled:opacity-50 shrink-0"
        >
          <ImagePlus className="w-5 h-5" />
        </button>

        <input
          type="text"
          value={text}
          disabled={disabled}
          onChange={(e) => handleChange(e.target.value)}
          placeholder={
            disabled
              ? "Select a chat to write a message..."
              : "Type a message..."
          }
          className="flex-1 px-4 py-2.5 text-sm bg-gray-100 border border-transparent focus:bg-white focus:border-green-500 rounded-full focus:outline-none text-gray-900 disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={disabled || busy || (!text.trim() && !selectedFile)}
          aria-label="Send message"
          className="w-10 h-10 rounded-full bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white flex items-center justify-center transition cursor-pointer shrink-0"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <SendHorizontal className="w-4 h-4" />
          )}
        </button>
      </form>
    </div>
  );
}
