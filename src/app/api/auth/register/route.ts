import connectDb from "@/lib/db";
import User from "@/models/user.model";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    await connectDb();
    const { name, email, password } = await req.json();

    // check the existence of user
    const existUser = await User.findOne({ email });
    if (existUser) {
      return NextResponse.json(
        { message: "email already exist please login" },
        { status: 400 },
      );
    }

    // check whether the password is greater than 6 character or not
    if (password.length < 6) {
      return NextResponse.json(
        { message: "password must be of least 6 character " },
        { status: 400 },
      );
    }

    //hashing the password for security
    const hashedPassword = await bcrypt.hash(password, 10);

    // creating the user after checking the credentials
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
    });
    return NextResponse.json(
      { message: "user registered succesfully" },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json({ message: "register error" }, { status: 500 });
  }
}
