import mongoose from "mongoose";
import dns from "dns";

// Set reliable public DNS and force IPv4 resolution to prevent Node ENOTFOUND / EBADRESP errors on Windows
if (process.platform === "win32") {
  try {
    dns.setDefaultResultOrder?.("ipv4first");
    dns.setServers(["8.8.8.8", "8.8.4.4"]);
  } catch (e) {
    console.warn("Could not set custom DNS configuration:", e);
  }
}

let cached = global.mongooseConn;
if (!cached) {
  cached = global.mongooseConn = { conn: null, promise: null };
}

const connectDb = async () => {
  const mongodbUrl = process.env.MONGODB_URI;
  if (!mongodbUrl) {
    throw new Error("MONGODB_URI environment variable is not defined");
  }

  if (cached.conn) {
    return cached.conn;
  }
  if (!cached.promise) {
    cached.promise = mongoose
      .connect(mongodbUrl, { serverSelectionTimeoutMS: 10000 })
      .then((c) => c.connection);
  }

  try {
    cached.conn = await cached.promise;
    console.log("MongoDB connected successfully");
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    console.error("MongoDB connection error:", error);
    throw error;
  }
};

export default connectDb;

