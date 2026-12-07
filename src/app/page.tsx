import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import ChatShell from "@/components/chat/ChatShell";

async function HomeContent() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  return (
    <ChatShell
      currentUser={{
        id: session.user.id,
        name: session.user.name ?? "User",
        email: session.user.email ?? "",
      }}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-gray-600">
          Loading chats...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
