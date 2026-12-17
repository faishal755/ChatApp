"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  RefreshCw,
} from "lucide-react";

const OTP_TTL_MS = 30 * 1000;

function parseExpiresAt(raw: string | null): number | null {
  if (!raw) return null;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? ts : null;
}

function getRemainingSeconds(expiresAtMs: number | null): number {
  if (!expiresAtMs) return 0;
  return Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
}

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") ?? "";
  const initialSent = searchParams.get("sent");
  const initialExpiresAt = parseExpiresAt(searchParams.get("expiresAt"));

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState(
    initialSent === "1"
      ? "We sent a 6-digit code to your email. Enter it within 30 seconds."
      : initialSent === "0"
        ? "Email delivery is not configured on the server. Check the server logs for your 6-digit code."
        : ""
  );
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(
    () => initialExpiresAt ?? (initialSent !== null ? Date.now() + OTP_TTL_MS : null)
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    getRemainingSeconds(
      initialExpiresAt ?? (initialSent !== null ? Date.now() + OTP_TTL_MS : null)
    )
  );
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const autoSentRef = useRef(false);

  const requestNewOtp = useCallback(async (targetEmail: string) => {
    const trimmed = targetEmail.trim();
    if (!trimmed) {
      setError("Please enter your email address first.");
      return;
    }

    setError("");
    setInfo("");
    setResending(true);

    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Failed to send verification code");
      } else {
        const nextExpiry =
          parseExpiresAt(data.expiresAt ?? null) ?? Date.now() + OTP_TTL_MS;
        setExpiresAtMs(nextExpiry);
        setSecondsLeft(getRemainingSeconds(nextExpiry));
        setOtp("");
        setInfo(data.message || "Verification code sent (valid for 30 seconds).");
      }
    } catch {
      setError("Failed to send verification code.");
    } finally {
      setResending(false);
    }
  }, []);

  // Automatically issue a fresh 30s code if arriving from /login without an active code
  useEffect(() => {
    if (!autoSentRef.current && initialEmail && initialSent === null) {
      autoSentRef.current = true;
      requestNewOtp(initialEmail);
    }
  }, [initialEmail, initialSent, requestNewOtp]);

  // Live 30-second countdown timer
  useEffect(() => {
    if (!expiresAtMs) return;

    const tick = () => {
      setSecondsLeft(getRemainingSeconds(expiresAtMs));
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [expiresAtMs]);

  const isExpired = expiresAtMs !== null && secondsLeft === 0;

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isExpired) {
      setError("Verification code expired. Please click Resend Code.");
      return;
    }

    setError("");
    setInfo("");
    setVerifying(true);

    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.message || "Verification failed");
        setVerifying(false);
        return;
      }

      router.push("/login?verified=1");
    } catch {
      setError("Something went wrong. Please try again.");
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 via-white to-emerald-50 p-4 text-gray-900">
      <div className="w-full max-w-md bg-white border border-green-100 rounded-2xl shadow-lg p-8">
        <div className="flex items-center gap-2.5 mb-2">
          <MessageCircle className="w-8 h-8 text-green-600" />
          <h1 className="text-2xl font-bold text-gray-900">
            Verify Your Email
          </h1>
        </div>
        <p className="text-sm text-gray-600 mb-5">
          Enter the 6-digit verification code within 30 seconds to activate your ChatApp account.
        </p>

        {expiresAtMs !== null && (
          <div
            className={`mb-4 rounded-xl border px-4 py-2.5 text-sm flex items-center justify-between ${
              isExpired
                ? "bg-amber-50 border-amber-200 text-amber-800"
                : "bg-emerald-50 border-emerald-200 text-emerald-800"
            }`}
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Clock className="w-4 h-4 shrink-0" />
              {isExpired ? "Code expired" : "Code expires in"}
            </span>
            <span className="font-mono font-bold tabular-nums">
              {formatCountdown(secondsLeft)}
            </span>
          </div>
        )}

        {info && (
          <div className="mb-4 rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
            <span>{info}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              6-Digit Verification Code
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="w-full pl-10 pr-4 py-2.5 tracking-widest font-semibold border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={verifying || isExpired}
            className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl transition cursor-pointer"
          >
            {verifying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Verifying...
              </>
            ) : isExpired ? (
              "Code Expired (Resend Below)"
            ) : (
              "Verify Email"
            )}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between text-sm">
          <button
            type="button"
            onClick={() => requestNewOtp(email)}
            disabled={resending}
            className="inline-flex items-center gap-1.5 text-green-700 font-medium hover:underline disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`}
            />
            {resending ? "Sending..." : "Resend Code"}
          </button>

          <Link
            href="/login"
            className="text-gray-600 hover:text-green-700 font-medium hover:underline"
          >
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-gray-600">
          Loading...
        </div>
      }
    >
      <VerifyEmailForm />
    </Suspense>
  );
}
