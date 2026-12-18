import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@wordfight/shared';
import type { Dictionaries } from './dictionary/Dictionary';
import { MatchManager } from './game/MatchManager';
import type { Store } from './store/Store';
import { registerRoutes } from './api/routes';
import { registerSocketHandlers } from './socket';

export interface CreateServerOptions {
  store: Store;
  dicts: Dictionaries;
  corsOrigin?: boolean | string[];
  logger?: boolean | { level: string };
  matchmakingTickMs?: number;
  authRateLimit?: number;
}

export async function createAppServer(opts: CreateServerOptions) {
  const app = Fastify({ logger: opts.logger ?? false });
  await app.register(cors, { origin: opts.corsOrigin ?? true });

  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, { userId: string }>(
    app.server,
    { cors: { origin: opts.corsOrigin ?? true }, pingInterval: 10_000, pingTimeout: 8_000 },
  );

  const manager = new MatchManager(io as never, opts.store, opts.dicts);
  registerRoutes(app, {
    store: opts.store,
    manager,
    dicts: opts.dicts,
    authRateLimit: opts.authRateLimit,
  });
  registerSocketHandlers(io, opts.store, manager);
  manager.startMatchmaking(opts.matchmakingTickMs);

  const close = async () => {
    manager.stop();
    opts.store.flush();
    io.close();
    await app.close();
  };

  return { app, io, manager, close };
}
