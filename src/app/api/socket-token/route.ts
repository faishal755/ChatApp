import { auth } from "@/auth";
import { signSocketToken } from "@/lib/socket-token";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  const user = session?.user;
  if (!user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    const token = signSocketToken({
      id: user.id,
      name: user.name ?? "",
      email: user.email ?? "",
    });

    return NextResponse.json({
      token,
      socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:5000",
    });
  } catch (error) {
    console.error("GET /api/socket-token error:", error);
    return NextResponse.json(
      { message: "Failed to issue socket token" },
      { status: 500 }
    );
  }
}
