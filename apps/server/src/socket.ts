import type { Server } from 'socket.io';
import { isGameMode, type ClientToServerEvents, type ServerToClientEvents } from '@wordfight/shared';
import type { MatchManager } from './game/MatchManager';
import type { Store } from './store/Store';

type IO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, { userId: string }>;

export function registerSocketHandlers(io: IO, store: Store, manager: MatchManager) {
  io.use((socket, next) => {
    const token = (socket.handshake.auth as { token?: string })?.token;
    const user = token ? store.getUserByToken(token) : null;
    if (!user) return next(new Error('UNAUTHORIZED'));
    socket.data.userId = user.id;
    next();
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    void socket.join(`user:${userId}`);
    manager.onConnected(userId);
    socket.emit('lobby:stats', manager.getStats());

    const busy = () => {
      if (manager.isBusy(userId)) {
        socket.emit('error:message', { message: 'Вы уже в матче' });
        manager.resync(userId);
        return true;
      }
      return false;
    };

    socket.on('queue:join', (p) => {
      if (!isGameMode(p?.mode) || busy()) return;
      manager.joinQueue(userId, p.mode);
    });

    socket.on('queue:leave', () => manager.leaveQueue(userId));

    socket.on('bot:start', (p) => {
      if (!isGameMode(p?.mode) || busy()) return;
      manager.leaveQueue(userId);
      manager.startBot(userId, p.mode, Number(p.botLevel) || 1);
    });

    socket.on('room:create', (p, ack) => {
      if (typeof ack !== 'function') return;
      if (!isGameMode(p?.mode)) return ack({ ok: false, error: 'Неверный режим' });
      if (manager.isBusy(userId)) return ack({ ok: false, error: 'Вы уже в матче' });
      const created = manager.createRoom(userId, p.mode, p.settings ?? {});
      ack({ ok: true, data: created });
    });

    socket.on('room:join', (p, ack) => {
      if (typeof ack !== 'function') return;
      const err = manager.joinRoom(userId, String(p?.code ?? ''));
      ack(err ? { ok: false, error: err } : { ok: true });
    });

    socket.on('room:leave', () => manager.closeRoomsOf(userId, 'cancelled'));

    socket.on('match:typing', (p) => manager.typing(userId, String(p?.matchId), Number(p?.length)));

    socket.on('match:submit_word', (p) =>
      manager.submit(userId, String(p?.matchId), String(p?.word ?? ''), p?.timings),
    );

    socket.on('match:leave', (p) => manager.leaveMatch(userId, String(p?.matchId)));

    socket.on('match:rematch', (p, ack) => {
      const err = manager.requestRematch(userId, String(p?.matchId ?? ''));
      if (typeof ack === 'function') ack(err ? { ok: false, error: err } : { ok: true });
      else if (err) socket.emit('error:message', { message: err });
    });

    socket.on('match:resync', () => manager.resync(userId));

    socket.on('disconnect', () => manager.onDisconnected(userId));
  });
}
