import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import connectDb from "./lib/db";
import User from "./models/user.model";
import bcrypt from "bcryptjs";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        // signIn

        // database connection
        await connectDb();

        //email verification for login
        const email = credentials.email;
        const user = await User.findOne({ email });
        if (!user) {
          throw new Error("user doesn't exist, please signIn");
        }

        // password check for the user
        const password = credentials.password as string;
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
          throw new Error("invalid password");
        }

        return {
          id: user._id.toString(),
          email: user.email,
          name: user.name,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    // inserting data in token
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.email = user.email;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.name = token.name as string;
        session.user.email = token.email as string;
        session.user.role = token.role as string;
      }
      return session;
    },
  },
  pages:{
    signIn:"/login",
    error:"/login"
  },
  session:{
    strategy: "jwt",
    maxAge:5*24*60*60*1000
  },
  secret: process.env.AUTH_SECRET
});
