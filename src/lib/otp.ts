import crypto from "crypto";
import type { IUser } from "@/models/user.model";
import { sendVerificationOtpEmail } from "@/lib/mailer";

export const OTP_TTL_SECONDS = 30;
const OTP_TTL_MS = OTP_TTL_SECONDS * 1000;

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
): Promise<{ delivered: boolean; expiresAt: string }> {
  const otp = crypto.randomInt(100000, 1000000).toString();
  const expiresAtDate = new Date(Date.now() + OTP_TTL_MS);
  user.otp = hashOtp(otp);
  user.otpExpiresAt = expiresAtDate;
  await user.save();

  const { delivered } = await sendVerificationOtpEmail(
    user.email,
    user.name,
    otp
  );
  return { delivered, expiresAt: expiresAtDate.toISOString() };
}
