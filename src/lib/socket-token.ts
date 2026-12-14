import crypto from "crypto";

// Create a simple signed token so the Socket.io server knows which user is connecting
export function signSocketToken(user: {
  id: string;
  name: string;
  email: string;
}): string {
  const secret = process.env.SOCKET_JWT_SECRET || process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is missing");
  }

  const payload = {
    sub: user.id,
    name: user.name,
    email: user.email,
    exp: Math.floor(Date.now() / 1000) + 3600, // expires in 1 hour
  };

  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("base64url");

  return `${data}.${signature}`;
}
