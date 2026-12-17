import express from "express";
import dotenv from "dotenv";
import dns from "dns";
import mongoose from "mongoose";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import User from "./models/user.model.js";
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

const ALLOWED_DISAPPEARING_SECONDS = new Set([0, 10, 60, 3600, 86400, 604800]);
const onlineUsers = new Map();

function addOnlineSocket(userId, socketId) {
  let sockets = onlineUsers.get(userId);
  const wasOffline = !sockets || sockets.size === 0;
  if (!sockets) {
    sockets = new Set();
    onlineUsers.set(userId, sockets);
  }
  sockets.add(socketId);
  return wasOffline;
}

function removeOnlineSocket(userId, socketId) {
  const sockets = onlineUsers.get(userId);
  if (!sockets) return true;
  sockets.delete(socketId);
  if (sockets.size === 0) {
    onlineUsers.delete(userId);
    return true;
  }
  return false;
}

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

  const becameOnline = addOnlineSocket(currentUserId, socket.id);
  socket.emit("online-users", Array.from(onlineUsers.keys()));
  if (becameOnline) {
    socket.broadcast.emit("user-online", { userId: currentUserId });
  }
  User.findByIdAndUpdate(currentUserId, {
    socketId: socket.id,
    isOnline: true,
  }).catch((error) => {
    console.error("Failed to mark user online:", error);
  });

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

  socket.on("sync-conversation", async ({ conversationId } = {}) => {
    try {
      if (
        typeof conversationId !== "string" ||
        !mongoose.Types.ObjectId.isValid(conversationId)
      ) {
        return;
      }

      const chat = await Conversation.findById(conversationId)
        .select("participants")
        .lean();
      if (!chat) return;

      const participantIds = (chat.participants || []).map((id) =>
        id.toString()
      );
      if (!participantIds.includes(currentUserId)) return;

      chatMembers.set(conversationId, participantIds);
      const rooms = participantIds.map((id) => `user:${id}`);
      io.to(rooms).emit("conversation-updated", { conversationId });
    } catch (error) {
      console.error("sync-conversation error:", error);
    }
  });

  socket.on("clear-chat", async ({ conversationId } = {}, callback) => {
    try {
      if (
        typeof conversationId !== "string" ||
        !mongoose.Types.ObjectId.isValid(conversationId)
      ) {
        return callback?.({ ok: false, error: "Invalid conversationId" });
      }

      const chat = await Conversation.findById(conversationId);
      if (!chat) {
        return callback?.({ ok: false, error: "Conversation not found" });
      }

      const participantIds = chat.participants.map((id) => id.toString());
      if (!participantIds.includes(currentUserId) || chat.isGroup) {
        return callback?.({ ok: false, error: "Forbidden" });
      }

      await Message.deleteMany({ conversation: conversationId });
      chat.lastMessage = null;
      if (chat.unreadCounts) {
        chat.unreadCounts.clear();
      }
      await chat.save();

      const rooms = participantIds.map((id) => `user:${id}`);
      io.to(rooms).emit("conversation-cleared", { conversationId });
      callback?.({ ok: true });
    } catch (error) {
      console.error("clear-chat error:", error);
      callback?.({ ok: false, error: "Failed to clear chat" });
    }
  });

  socket.on("delete-chat", async ({ conversationId } = {}, callback) => {
    try {
      if (
        typeof conversationId !== "string" ||
        !mongoose.Types.ObjectId.isValid(conversationId)
      ) {
        return callback?.({ ok: false, error: "Invalid conversationId" });
      }

      const chat = await Conversation.findById(conversationId);
      if (!chat) {
        return callback?.({ ok: false, error: "Conversation not found" });
      }

      const participantIds = chat.participants.map((id) => id.toString());
      if (!participantIds.includes(currentUserId) || chat.isGroup) {
        return callback?.({ ok: false, error: "Forbidden" });
      }

      await Message.deleteMany({ conversation: conversationId });
      await Conversation.findByIdAndDelete(conversationId);
      chatMembers.delete(conversationId);

      const rooms = participantIds.map((id) => `user:${id}`);
      io.to(rooms).emit("conversation-deleted", { conversationId });
      callback?.({ ok: true });
    } catch (error) {
      console.error("delete-chat error:", error);
      callback?.({ ok: false, error: "Failed to delete chat" });
    }
  });

  socket.on(
    "set-disappearing",
    async ({ conversationId, disappearingSeconds } = {}, callback) => {
      try {
        const seconds = Number(disappearingSeconds);
        if (
          typeof conversationId !== "string" ||
          !mongoose.Types.ObjectId.isValid(conversationId) ||
          !ALLOWED_DISAPPEARING_SECONDS.has(seconds)
        ) {
          return callback?.({ ok: false, error: "Invalid disappearing timer" });
        }

        const chat = await Conversation.findById(conversationId);
        if (!chat) {
          return callback?.({ ok: false, error: "Conversation not found" });
        }

        const participantIds = chat.participants.map((id) => id.toString());
        if (!participantIds.includes(currentUserId) || chat.isGroup) {
          return callback?.({ ok: false, error: "Forbidden" });
        }

        chat.disappearingSeconds = seconds;
        await chat.save();

        const rooms = participantIds.map((id) => `user:${id}`);
        io.to(rooms).emit("disappearing-updated", {
          conversationId,
          disappearingSeconds: seconds,
        });
        callback?.({ ok: true, disappearingSeconds: seconds });
      } catch (error) {
        console.error("set-disappearing error:", error);
        callback?.({ ok: false, error: "Failed to set disappearing timer" });
      }
    }
  );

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
      const imageUrl =
        typeof payload?.imageUrl === "string" ? payload.imageUrl.trim() : "";

      if (
        !mongoose.Types.ObjectId.isValid(conversationId) ||
        (!text && !imageUrl)
      ) {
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

      const expiresAt =
        chat.disappearingSeconds > 0
          ? new Date(Date.now() + chat.disappearingSeconds * 1000)
          : null;

      const message = await Message.create({
        conversation: conversationId,
        sender: currentUserId,
        text,
        imageUrl,
        readBy: [currentUserId],
        expiresAt,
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
        expiresAt: saved.expiresAt ? saved.expiresAt.toISOString() : null,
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

  socket.on("disconnect", async () => {
    for (const cid of typingIn) {
      sendStopTyping(cid);
    }
    const wentOffline = removeOnlineSocket(currentUserId, socket.id);
    if (wentOffline) {
      io.emit("user-offline", { userId: currentUserId });
      try {
        await User.findByIdAndUpdate(currentUserId, {
          socketId: null,
          isOnline: false,
        });
      } catch (error) {
        console.error("Failed to mark user offline:", error);
      }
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
