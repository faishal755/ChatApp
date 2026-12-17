import { io, type Socket } from "socket.io-client";

export function createChatSocket(socketUrl: string, token: string): Socket {
  return io(socketUrl, {
    auth: { token },
    autoConnect: false,
    transports: ["polling", "websocket"],
    timeout: 20000,
  });
}
