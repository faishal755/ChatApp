import connectDb from "@/lib/db";
import { issueVerificationOtp, OTP_TTL_SECONDS } from "@/lib/otp";
import User from "@/models/user.model";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    await connectDb();
    const body = await req.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!name || !email || !password) {
      return NextResponse.json(
        { message: "name, email, and password are required" },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { message: "password must be at least 6 characters" },
        { status: 400 }
      );
    }

    const existUser = await User.findOne({ email });
    if (existUser) {
      return NextResponse.json(
        { message: "email already exists, please login" },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      isEmailVerified: false,
    });

    const { delivered, expiresAt } = await issueVerificationOtp(user);

    return NextResponse.json(
      {
        message: delivered
          ? "Account created. Verification code sent to your email."
          : "Account created. Check the server logs for your verification code.",
        requiresVerification: true,
        emailSent: delivered,
        expiresAt,
        ttlSeconds: OTP_TTL_SECONDS,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Register error:", error);
    return NextResponse.json({ message: "register error" }, { status: 500 });
  }
}
