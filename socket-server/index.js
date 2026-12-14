import express from "express";
import dotenv from "dotenv";
import dns from "dns";
import mongoose from "mongoose";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import "./models/user.model.js";
import Conversation from "./models/conversation.model.js";
import Message from "./models/message.model.js";
import { verifySocketToken } from "./utils/token.js";

dotenv.config();

// fix windows dns for mongodb+srv
if (process.platform === "win32") {
  try {
    dns.setDefaultResultOrder?.("ipv4first");
    dns.setServers(["8.8.8.8", "8.8.4.4"]);
  } catch (e) {
    console.warn("dns setup failed:", e);
  }
}

const port = process.env.PORT || 5000;
const mongodbUrl = process.env.MONGODB_URI;
const envOrigins = (process.env.NEXT_BASE_URL || "")
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean);
const allowedOrigins = [
  ...new Set(["http://localhost:3000", "http://127.0.0.1:3000", ...envOrigins]),
];

const app = express();
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({
    ok: mongoose.connection.readyState === 1,
    dbState: mongoose.connection.readyState,
    service: "socket-server",
  });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// used by /api/messages when socket is offline on client
app.post("/internal/new-message", (req, res) => {
  const secret = process.env.SOCKET_JWT_SECRET || process.env.AUTH_SECRET;
  if (!secret || req.headers["x-internal-secret"] !== secret) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }

  const { message, participantIds } = req.body || {};
  if (!message?.conversationId || !Array.isArray(participantIds)) {
    return res.status(400).json({ ok: false, error: "Invalid payload" });
  }

  const rooms = [
    `conversation:${message.conversationId}`,
    ...participantIds.map((id) => `user:${id}`),
  ];
  io.to(rooms).emit("new-message", message);
  return res.json({ ok: true });
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    const user = verifySocketToken(token);
    socket.userId = user.sub;
    socket.userName = user.name || "Someone";
    next();
  } catch (error) {
    next(new Error("Unauthorized: " + error.message));
  }
});

io.on("connection", (socket) => {
  const currentUserId = socket.userId;
  const currentUserName = socket.userName;
  console.log("User connected:", currentUserId);

  const chatMembers = new Map();
  const typingIn = new Set();

  function getRooms(conversationId) {
    const participants = chatMembers.get(conversationId) || [];
    return [
      `conversation:${conversationId}`,
      ...participants.map((id) => `user:${id}`),
    ];
  }

  async function checkMember(conversationId) {
    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return { ok: false, error: "Invalid conversationId" };
    }
    if (chatMembers.has(conversationId)) {
      return { ok: true };
    }

    const chat = await Conversation.findById(conversationId)
      .select("participants")
      .lean();
    if (!chat) {
      return { ok: false, error: "Conversation not found" };
    }

    const ids = (chat.participants || []).map((id) => id.toString());
    if (!ids.includes(currentUserId)) {
      return { ok: false, error: "Forbidden" };
    }

    chatMembers.set(conversationId, ids);
    return { ok: true };
  }

  function sendStopTyping(conversationId) {
    if (!typingIn.has(conversationId)) return;
    typingIn.delete(conversationId);
    socket.to(getRooms(conversationId)).emit("user-stop-typing", {
      conversationId,
      userId: currentUserId,
    });
  }

  socket.join(`user:${currentUserId}`);

  socket.on("join-conversation", async (conversationId, callback) => {
    try {
      const check = await checkMember(conversationId);
      if (!check.ok) {
        return callback?.({ ok: false, error: check.error });
      }
      socket.join(`conversation:${conversationId}`);
      callback?.({ ok: true });
    } catch (error) {
      console.error("join-conversation error:", error);
      callback?.({ ok: false, error: "Failed to join conversation" });
    }
  });

  socket.on("leave-conversation", (conversationId) => {
    if (typeof conversationId === "string") {
      sendStopTyping(conversationId);
      socket.leave(`conversation:${conversationId}`);
    }
  });

  socket.on("typing", async (payload) => {
    try {
      const conversationId = payload?.conversationId?.trim?.() || "";
      const check = await checkMember(conversationId);
      if (!check.ok) return;

      typingIn.add(conversationId);
      socket.to(getRooms(conversationId)).emit("user-typing", {
        conversationId,
        userId: currentUserId,
        userName: currentUserName,
      });
    } catch (error) {
      console.error("typing error:", error);
    }
  });

  socket.on("stop-typing", (payload) => {
    const conversationId = payload?.conversationId?.trim?.() || "";
    if (conversationId) {
      sendStopTyping(conversationId);
    }
  });

  socket.on("mark-read", async (payload, callback) => {
    try {
      const conversationId = payload?.conversationId?.trim?.() || "";
      const check = await checkMember(conversationId);
      if (!check.ok) {
        return callback?.({ ok: false, error: check.error });
      }

      await Conversation.updateOne(
        { _id: conversationId },
        { $set: { [`unreadCounts.${currentUserId}`]: 0 } }
      );
      await Message.updateMany(
        { conversation: conversationId, readBy: { $ne: currentUserId } },
        { $addToSet: { readBy: currentUserId } }
      );

      io.to([`user:${currentUserId}`, `conversation:${conversationId}`]).emit(
        "conversation-read",
        { conversationId, userId: currentUserId }
      );
      callback?.({ ok: true });
    } catch (error) {
      console.error("mark-read error:", error);
      callback?.({ ok: false, error: "Failed to mark read" });
    }
  });

  socket.on("send-message", async (payload, callback) => {
    try {
      const conversationId = payload?.conversationId?.trim?.() || "";
      const text = payload?.text?.trim?.() || "";

      if (!mongoose.Types.ObjectId.isValid(conversationId) || !text) {
        return callback?.({ ok: false, error: "Invalid message data" });
      }

      const chat = await Conversation.findById(conversationId);
      if (!chat) {
        return callback?.({ ok: false, error: "Conversation not found" });
      }

      const participantIds = chat.participants.map((id) => id.toString());
      if (!participantIds.includes(currentUserId)) {
        return callback?.({ ok: false, error: "Forbidden" });
      }

      chatMembers.set(conversationId, participantIds);

      const message = await Message.create({
        conversation: conversationId,
        sender: currentUserId,
        text,
        readBy: [currentUserId],
      });

      if (!chat.unreadCounts) {
        chat.unreadCounts = new Map();
      }
      chat.lastMessage = message._id;
      for (const pid of participantIds) {
        if (pid !== currentUserId) {
          chat.unreadCounts.set(pid, (chat.unreadCounts.get(pid) ?? 0) + 1);
        }
      }
      await chat.save();

      const saved = await Message.findById(message._id)
        .populate("sender", "_id name email")
        .lean();

      const cleanMessage = {
        id: saved._id.toString(),
        conversationId: saved.conversation.toString(),
        sender: {
          id: saved.sender._id.toString(),
          name: saved.sender.name,
          email: saved.sender.email,
        },
        text: saved.text || "",
        imageUrl: saved.imageUrl || "",
        createdAt: saved.createdAt.toISOString(),
      };

      sendStopTyping(conversationId);

      const rooms = [
        `conversation:${conversationId}`,
        ...participantIds.map((id) => `user:${id}`),
      ];

      io.to(rooms).emit("new-message", cleanMessage);
      callback?.({ ok: true, message: cleanMessage });
    } catch (error) {
      console.error("send-message error:", error);
      callback?.({ ok: false, error: "Failed to send message" });
    }
  });

  socket.on("disconnect", () => {
    for (const cid of typingIn) {
      sendStopTyping(cid);
    }
    console.log("User disconnected:", currentUserId);
  });

  // join existing chats after socket listeners are ready
  Conversation.find({ participants: currentUserId })
    .select("_id participants")
    .lean()
    .then((myChats) => {
      for (const chat of myChats) {
        const cid = chat._id.toString();
        chatMembers.set(
          cid,
          (chat.participants || []).map((id) => id.toString())
        );
        socket.join(`conversation:${cid}`);
      }
    })
    .catch((error) => {
      console.error("Failed to join chat rooms:", error);
    });
});

async function start() {
  if (!mongodbUrl) {
    console.error("MONGODB_URI is not configured");
    process.exit(1);
  }

  try {
    await mongoose.connect(mongodbUrl, { serverSelectionTimeoutMS: 10000 });
    console.log("MongoDB connected");
  } catch (error) {
    console.error("MongoDB connection error:", error);
    process.exit(1);
  }

  server.listen(port, () => {
    console.log(`Socket server listening on port ${port}`);
  });
}

start();
