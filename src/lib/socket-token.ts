import crypto from "crypto";

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export interface SocketTokenPayload {
  sub: string;
  name: string;
  email: string;
  iat: number;
  exp: number;
}

export function signSocketToken(
  user: { id: string; name: string; email: string },
  ttlSeconds = 3600
): string {
  const secret = process.env.SOCKET_JWT_SECRET || process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET or SOCKET_JWT_SECRET is not configured");
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      name: user.name,
      email: user.email,
      iat: now,
      exp: now + ttlSeconds,
    } satisfies SocketTokenPayload)
  );

  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest();

  return `${header}.${payload}.${base64UrlEncode(signature)}`;
}
