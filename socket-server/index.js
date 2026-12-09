import express from "express";
import dotenv from "dotenv";
import mongoose from "mongoose";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import "./models/user.model.js";
import Conversation from "./models/conversation.model.js";
import Message from "./models/message.model.js";
import { verifySocketToken } from "./utils/token.js";

dotenv.config();

const port = process.env.PORT || 5000;
const mongodbUrl = process.env.MONGODB_URI;
const rawOrigins = process.env.NEXT_BASE_URL || "http://localhost:3000";
const allowedOrigins = rawOrigins
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOrigin = allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins;

const connectDb = async () => {
  if (!mongodbUrl) {
    console.error("MONGODB_URI is not configured");
    return;
  }
  try {
    await mongoose.connect(mongodbUrl);
    console.log("db connected");
  } catch (error) {
    console.log(`db error ${error}`);
  }
};

const app = express();
app.use(cors({ origin: corsOrigin, credentials: true }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "socket-server" });
});

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

const convRoom = (conversationId) => `conversation:${conversationId}`;
const userRoom = (userId) => `user:${userId}`;

// Authenticate every Socket.io connection using the signed token from Next.js
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    const decoded = verifySocketToken(token);
    socket.userId = decoded.sub;
    socket.user = {
      id: decoded.sub,
      name: decoded.name || "",
      email: decoded.email || "",
    };
    next();
  } catch (error) {
    next(new Error("Unauthorized: " + error.message));
  }
});

io.on("connection", async (socket) => {
  const currentUserId = socket.userId;
  console.log(`Socket connected: ${socket.id} (user ${currentUserId})`);

  socket.join(userRoom(currentUserId));

  try {
    const userConversations = await Conversation.find({
      participants: currentUserId,
    })
      .select("_id")
      .lean();

    for (const conv of userConversations) {
      socket.join(convRoom(conv._id.toString()));
    }
  } catch (error) {
    console.error("Socket setup error:", error);
  }

  socket.on("join-conversation", async (conversationId, callback) => {
    try {
      if (
        typeof conversationId !== "string" ||
        !mongoose.Types.ObjectId.isValid(conversationId)
      ) {
        callback?.({ ok: false, error: "Invalid conversationId" });
        return;
      }

      const conv = await Conversation.findById(conversationId)
        .select("participants")
        .lean();

      const isMember = conv?.participants?.some(
        (p) => p.toString() === currentUserId
      );
      if (!isMember) {
        callback?.({ ok: false, error: "Forbidden" });
        return;
      }

      socket.join(convRoom(conversationId));
      callback?.({ ok: true });
    } catch (error) {
      console.error("join-conversation error:", error);
      callback?.({ ok: false, error: "Failed to join conversation" });
    }
  });

  socket.on("leave-conversation", (conversationId) => {
    if (typeof conversationId === "string") {
      socket.leave(convRoom(conversationId));
    }
  });

  // Save and Emit pattern: store in MongoDB first, then broadcast to room + participants
  socket.on("send-message", async (payload, callback) => {
    try {
      const conversationId =
        typeof payload?.conversationId === "string"
          ? payload.conversationId.trim()
          : "";
      const text = typeof payload?.text === "string" ? payload.text.trim() : "";

      if (
        !conversationId ||
        !mongoose.Types.ObjectId.isValid(conversationId)
      ) {
        callback?.({ ok: false, error: "Valid conversationId is required" });
        return;
      }

      if (!text) {
        callback?.({ ok: false, error: "Message text is required" });
        return;
      }

      const conversation = await Conversation.findById(conversationId);
      if (!conversation) {
        callback?.({ ok: false, error: "Conversation not found" });
        return;
      }

      const isMember = conversation.participants.some(
        (p) => p.toString() === currentUserId
      );
      if (!isMember) {
        callback?.({ ok: false, error: "Forbidden" });
        return;
      }

      const message = await Message.create({
        conversation: conversationId,
        sender: currentUserId,
        text,
        readBy: [currentUserId],
      });

      conversation.lastMessage = message._id;
      for (const participantId of conversation.participants) {
        const pid = participantId.toString();
        if (pid !== currentUserId) {
          const prev = conversation.unreadCounts.get(pid) ?? 0;
          conversation.unreadCounts.set(pid, prev + 1);
        }
      }
      await conversation.save();

      const populated = await Message.findById(message._id)
        .populate("sender", "_id name email")
        .lean();

      const serialized = {
        id: populated._id.toString(),
        conversationId: populated.conversation.toString(),
        sender: {
          id: populated.sender._id.toString(),
          name: populated.sender.name,
          email: populated.sender.email,
        },
        text: populated.text ?? "",
        imageUrl: populated.imageUrl ?? "",
        createdAt: populated.createdAt.toISOString(),
      };

      const targetRooms = [
        convRoom(conversationId),
        ...conversation.participants.map((p) => userRoom(p.toString())),
      ];

      io.to(targetRooms).emit("new-message", serialized);
      callback?.({ ok: true, message: serialized });
    } catch (error) {
      console.error("send-message error:", error);
      callback?.({ ok: false, error: "Failed to send message" });
    }
  });

  socket.on("disconnect", () => {
    console.log(`Socket disconnected: ${socket.id} (user ${currentUserId})`);
  });
});

server.listen(port, () => {
  console.log(`Socket server listening on port ${port}`);
  connectDb();
});
