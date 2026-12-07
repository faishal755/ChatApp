"use client";

import React, { useState } from "react";
import { signOut } from "next-auth/react";
import { CheckCircle2, LogOut, MessageCircle, ShieldCheck } from "lucide-react";

interface SessionPanelProps {
  user: {
    id: string;
    name: string;
    email: string;
  };
}

export default function SessionPanel({ user }: SessionPanelProps) {
  const [meResponse, setMeResponse] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const testProtectedRoute = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      setMeResponse(JSON.stringify({ status: res.status, ...data }, null, 2));
    } catch {
      setMeResponse("Failed to fetch /api/auth/me");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-emerald-50 flex items-center justify-center p-4 text-gray-900">
      <div className="w-full max-w-lg bg-white border border-green-100 rounded-2xl shadow-lg p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-8 h-8 text-green-600" />
            <div>
              <h1 className="text-xl font-bold text-gray-900">ChatApp</h1>
              <p className="text-xs text-green-700 font-medium">
                Module 1 Checkpoint Ready
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-red-600 border border-gray-200 px-3 py-1.5 rounded-xl transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>

        <div className="rounded-xl bg-green-50 border border-green-200 p-4 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-gray-900">
              Signed in as {user.name}
            </p>
            <p className="text-gray-600">{user.email}</p>
            <p className="text-xs text-gray-500 mt-1">User ID: {user.id}</p>
          </div>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={testProtectedRoute}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-semibold py-2.5 px-4 rounded-xl transition cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            {loading ? "Fetching..." : "Test Protected Route (/api/auth/me)"}
          </button>

          {meResponse && (
            <pre className="bg-gray-900 text-green-300 text-xs rounded-xl p-4 overflow-x-auto">
              {meResponse}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
