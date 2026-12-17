# ChatApp

A real-time chat application built with Next.js (App Router), NextAuth v5, MongoDB, and a separate Express + Socket.io server.

## What it does

- Sign up with email OTP verification and sign in with NextAuth credentials
- Search users and start 1-on-1 chats or create group chats (with admin-only member adds)
- Send real-time text and image messages over Socket.io with REST fallback
- Online/offline status, typing indicators, unread counts, and sound/browser alerts
- Cursor pagination for older messages, disappearing message timers, and clear/delete options for private chats

## Running locally

1. Set up `.env.local` in the root folder (see `.env.example`) and `socket-server/.env` (see `socket-server/.env.example`, using the same `MONGODB_URI` and `AUTH_SECRET`).

2. Start the socket server:
   ```bash
   cd socket-server
   npm install
   npm run dev
   ```

3. Start the Next.js app in another terminal:
   ```bash
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000`.

## Deployment (Render)

Create two Web Services from this repo:

1. **Socket server** (`Root Directory: socket-server`)
   - Build: `npm install`
   - Start: `npm start`
   - Env: `MONGODB_URI`, `AUTH_SECRET`, `NEXT_BASE_URL`

2. **Next.js app** (`Root Directory: .`)
   - Build: `npm install && npm run build`
   - Start: `npm start`
   - Env: `MONGODB_URI`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `NEXT_PUBLIC_SOCKET_URL`
   - Optional: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` for image hosting, and `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` for OTP emails
