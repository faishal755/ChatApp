# Real-time Chat App (Next.js + Socket.io + MongoDB)

A full-stack real-time chat application built with Next.js 16 (App Router), NextAuth v5, MongoDB/Mongoose, and a dedicated Express + Socket.io server.

## Features

- **Authentication & Email OTP**: Register, verify email via 6-digit OTP (SMTP or terminal fallback), login, and protected routes with NextAuth Credentials & JWT sessions.
- **1-on-1 & Group Chats**: User search, find-or-create 1-on-1 chats, group creation, and admin-only member additions.
- **Real-time Messaging**: Authenticated Socket.io connections, per-conversation rooms, and Save-and-Emit persistence with REST fallback.
- **Presence, Typing, Read Receipts & Notifications**: Live online/offline indicators, typing indicators, unread badge clearing, sound alerts, and browser notifications.
- **Paginated History, Image Sharing & Private Chat Controls**: Cursor-based older message loading, image uploads (Cloudinary in production, `public/uploads/` fallback locally), disappearing message timers, and clear/delete chat controls.

## Local Development

1. Configure environment variables:
   - Root `.env.local` (see `.env.example`)
   - `socket-server/.env` (see `socket-server/.env.example`, with matching `AUTH_SECRET` and `MONGODB_URI`)

2. Start the Socket.io server (Terminal 1):
   ```bash
   cd socket-server
   npm install
   npm run dev
   ```

3. Start the Next.js app (Terminal 2):
   ```bash
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000`.

## Deployment (Render / Vercel + Cloudinary)

1. **Deploy `socket-server` (Render / Railway / Fly.io)**:
   - Root directory: `socket-server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Env vars: `MONGODB_URI`, `AUTH_SECRET`, `NEXT_BASE_URL=https://your-app-url` (supports comma-separated origins)

2. **Deploy Next.js client (Render / Vercel)**:
   - Root directory: `.`
   - Env vars:
     - `MONGODB_URI`
     - `AUTH_SECRET` (same value as `socket-server`)
     - `AUTH_TRUST_HOST=true` (also enabled via `trustHost: true` in `src/auth.ts`)
     - `NEXT_PUBLIC_SOCKET_URL=https://your-socket-server.onrender.com`
     - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (recommended for persistent image uploads)
     - Optional SMTP vars: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
