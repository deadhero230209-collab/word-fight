import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@wordfight/shared';
import { getApiBase } from './api';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameSocket | null = null;
let currentToken: string | null = null;

export function getSocket(token: string): GameSocket {
  if (socket && currentToken === token) return socket;
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
  }
  currentToken = token;
  const base = getApiBase();
  socket = io(base || undefined, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 600,
    reconnectionDelayMax: 4000,
  });
  return socket;
}

export function getActiveSocket(): GameSocket | null {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
    currentToken = null;
  }
}
