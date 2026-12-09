import crypto from "crypto";

function base64UrlDecode(segment) {
  const padded =
    segment.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (segment.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

function base64UrlEncode(buffer) {
  return buffer
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function verifySocketToken(token) {
  const secret = process.env.SOCKET_JWT_SECRET || process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET or SOCKET_JWT_SECRET is not configured");
  }

  if (typeof token !== "string") {
    throw new Error("Missing token");
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed token");
  }

  const [header, payload, signature] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac("sha256", secret).update(`${header}.${payload}`).digest()
  );

  const actualBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    throw new Error("Invalid token signature");
  }

  const decoded = JSON.parse(base64UrlDecode(payload).toString("utf8"));
  const now = Math.floor(Date.now() / 1000);
  if (!decoded.sub || (decoded.exp && decoded.exp < now)) {
    throw new Error("Token expired or missing subject");
  }

  return decoded;
}
