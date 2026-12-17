import crypto from "crypto";
import type { IUser } from "@/models/user.model";
import { sendVerificationOtpEmail } from "@/lib/mailer";

const OTP_TTL_MS = 10 * 60 * 1000;

export function hashOtp(otp: string): string {
  const secret = process.env.AUTH_SECRET || "chat-app-otp-fallback";
  return crypto.createHmac("sha256", secret).update(otp).digest("hex");
}

export function verifyOtpHash(otp: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashOtp(otp));
  const stored = Buffer.from(storedHash);
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

export async function issueVerificationOtp(
  user: IUser
): Promise<{ delivered: boolean }> {
  const otp = crypto.randomInt(100000, 1000000).toString();
  user.otp = hashOtp(otp);
  user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
  await user.save();

  return sendVerificationOtpEmail(user.email, user.name, otp);
}
