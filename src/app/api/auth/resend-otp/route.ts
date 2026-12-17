import connectDb from "@/lib/db";
import { issueVerificationOtp, OTP_TTL_SECONDS } from "@/lib/otp";
import User from "@/models/user.model";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    await connectDb();
    const body = await req.json();
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email) {
      return NextResponse.json(
        { message: "Email is required" },
        { status: 400 }
      );
    }

    const user = await User.findOne({ email });
    if (!user) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    if (user.isEmailVerified) {
      return NextResponse.json(
        { message: "Email is already verified" },
        { status: 400 }
      );
    }

    const { delivered, expiresAt } = await issueVerificationOtp(user);

    return NextResponse.json({
      message: delivered
        ? "A new verification code was sent to your email."
        : "New code generated. Check the server logs for your code.",
      emailSent: delivered,
      expiresAt,
      ttlSeconds: OTP_TTL_SECONDS,
    });
  } catch (error) {
    console.error("Resend OTP error:", error);
    return NextResponse.json(
      { message: "Failed to resend verification code" },
      { status: 500 }
    );
  }
}
