import crypto from "crypto";

// Verify the signed token sent by the Next.js app
export function verifySocketToken(token) {
  const secret = process.env.SOCKET_JWT_SECRET || process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is missing");
  }

  if (typeof token !== "string" || !token.includes(".")) {
    throw new Error("Invalid token");
  }

  const [data, signature] = token.split(".");
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("base64url");

  const actualBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);

  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    throw new Error("Invalid signature");
  }

  const user = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  const now = Math.floor(Date.now() / 1000);

  if (!user.sub || (user.exp && user.exp < now)) {
    throw new Error("Token expired");
  }

  return user;
}
