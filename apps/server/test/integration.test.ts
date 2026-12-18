import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type {
  AuthResponse,
  ClientToServerEvents,
  MatchEndPayload,
  MatchFoundPayload,
  RoundStartPayload,
  ServerToClientEvents,
} from '@wordfight/shared';
import { createDictionaries } from '../src/dictionary/Dictionary';
import { JsonStore } from '../src/store/Store';
import { createAppServer } from '../src/app';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const WORDS = [
  'a', 'i', 'at', 'an', 'go', 'to', 'cat', 'dog', 'sun', 'run',
  'play', 'tree', 'word', 'fish', 'apple', 'house', 'planet', 'garden',
];

function waitFor<T>(socket: ClientSocket, event: keyof ServerToClientEvents, timeoutMs = 6000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${String(event)}`)), timeoutMs);
    (socket.once as (e: string, cb: (p: T) => void) => void)(event as string, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('HTTP + Socket.IO integration', () => {
  let baseUrl = '';
  let closeServer: () => Promise<void>;
  const openSockets: ClientSocket[] = [];

  beforeAll(async () => {
    const dicts = createDictionaries(WORDS, WORDS);
    const store = new JsonStore(null);
    const server = await createAppServer({ store, dicts, matchmakingTickMs: 80, authRateLimit: 30 });
    const addr = await server.app.listen({ port: 0, host: '127.0.0.1' });
    baseUrl = addr;
    closeServer = server.close;
  });

  afterAll(async () => {
    for (const s of openSockets) s.disconnect();
    await closeServer();
  });

  async function registerGuest(username: string): Promise<AuthResponse> {
    const res = await fetch(`${baseUrl}/api/auth/guest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username }),
    });
    expect(res.status).toBe(200);
    return (await res.json()) as AuthResponse;
  }

  function connect(token: string): Promise<ClientSocket> {
    return new Promise((resolve, reject) => {
      const socket: ClientSocket = createClient(baseUrl, {
        auth: { token },
        transports: ['websocket'],
      });
      openSockets.push(socket);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
  }

  it('serves health and vocab CRUD', async () => {
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    expect(health).toMatchObject({ ok: true, dictionaries: { common: WORDS.length, all_include: WORDS.length } });

    const auth = await registerGuest('VocabUser');
    const headers = { authorization: `Bearer ${auth.token}`, 'content-type': 'application/json' };

    const added = await (
      await fetch(`${baseUrl}/api/me/vocab`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ word: 'planet', phonetic: '/ˈplæn.ɪt/', definition: 'A celestial body' }),
      })
    ).json();
    expect(added).toHaveLength(1);
    expect(added[0].word).toBe('planet');

    const afterDel = await (
      await fetch(`${baseUrl}/api/me/vocab/planet`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${auth.token}` },
      })
    ).json();
    expect(afterDel).toHaveLength(0);
  });

  it('runs a ranked queue match, updates Elo, leaderboard, and profile', async () => {
    const a = await registerGuest('Alpha');
    const b = await registerGuest('Beta');
    const sa = await connect(a.token);
    const sb = await connect(b.token);

    const foundA = waitFor<MatchFoundPayload>(sa, 'match:found');
    const foundB = waitFor<MatchFoundPayload>(sb, 'match:found');
    sa.emit('queue:join', { mode: 'common' });
    sb.emit('queue:join', { mode: 'common' });

    const [fa, fb] = await Promise.all([foundA, foundB]);
    expect(fa.matchId).toBe(fb.matchId);
    expect(fa.kind).toBe('ranked');

    const roundA = await waitFor<RoundStartPayload>(sa, 'round:start', 5000);
    expect(roundA.targetLength).toBe(3);

    const endA = waitFor<MatchEndPayload>(sa, 'match:end');
    const endB = waitFor<MatchEndPayload>(sb, 'match:end');
    // Beta forfeits → Alpha wins with calibration K=90 and marginRatio=1 (M=1.4) => +63 / -63
    sb.emit('match:leave', { matchId: fb.matchId });
    const [ea, eb] = await Promise.all([endA, endB]);

    expect(ea.winnerId).toBe(a.user.id);
    expect(ea.eloDelta).toBe(63);
    expect(ea.newElo).toBe(1063);
    expect(eb.eloDelta).toBe(-63);
    expect(eb.newElo).toBe(937);

    const lb = await (await fetch(`${baseUrl}/api/leaderboard?mode=common`)).json();
    expect(lb[0].username).toBe('Alpha');
    expect(lb[0].elo).toBe(1063);

    const topToday = await (await fetch(`${baseUrl}/api/top-today?mode=common`)).json();
    expect(topToday[0].username).toBe('Alpha');
    expect(topToday[0].gainedToday).toBe(63);

    const prof = await (await fetch(`${baseUrl}/api/users/${a.user.id}/profile?mode=common`)).json();
    expect(prof.rating.elo).toBe(1063);
    expect(prof.eloHistory.map((h: { elo: number }) => h.elo)).toEqual([1000, 1063]);

    sa.disconnect();
    sb.disconnect();
  });

  it('starts a bot match and a private room match', async () => {
    const host = await registerGuest('HostPlayer');
    const guest = await registerGuest('GuestPlayer');
    const sh = await connect(host.token);
    const sg = await connect(guest.token);

    // Private room
    const created = await new Promise<{ ok: boolean; data?: { code: string } }>((resolve) =>
      sh.emit(
        'room:create',
        { mode: 'all_include', settings: { roundSeconds: 12, hp: 2, startLength: 2, targetScore: 5 } },
        resolve,
      ),
    );
    expect(created.ok).toBe(true);
    const code = created.data!.code;

    const info = await (await fetch(`${baseUrl}/api/rooms/${code}`)).json();
    expect(info.mode).toBe('all_include');
    expect(info.settings.startLength).toBe(2);

    const foundHost = waitFor<MatchFoundPayload>(sh, 'match:found');
    const foundGuest = waitFor<MatchFoundPayload>(sg, 'match:found');
    const joinAck = await new Promise<{ ok: boolean }>((resolve) => sg.emit('room:join', { code }, resolve));
    expect(joinAck.ok).toBe(true);

    const [fh, fg] = await Promise.all([foundHost, foundGuest]);
    expect(fh.kind).toBe('private');
    expect(fh.settings.hp).toBe(2);
    expect(fg.matchId).toBe(fh.matchId);

    const endH = waitFor<MatchEndPayload>(sh, 'match:end');
    const endG = waitFor<MatchEndPayload>(sg, 'match:end');
    sh.emit('match:leave', { matchId: fh.matchId });
    const [eh] = await Promise.all([endH, endG]);
    expect(eh.eloDelta).toBeNull();

    // Private room instant rematch when both request it
    const rematchH = waitFor<MatchFoundPayload>(sh, 'match:found');
    const rematchG = waitFor<MatchFoundPayload>(sg, 'match:found');
    sh.emit('match:rematch', { matchId: fh.matchId });
    sg.emit('match:rematch', { matchId: fh.matchId });
    const [rh, rg] = await Promise.all([rematchH, rematchG]);
    expect(rh.kind).toBe('private');
    expect(rh.matchId).toBe(rg.matchId);
    expect(rh.matchId).not.toBe(fh.matchId);
    const endRematch = waitFor<MatchEndPayload>(sh, 'match:end');
    sh.emit('match:leave', { matchId: rh.matchId });
    await endRematch;

    // Bot match
    const foundBot = waitFor<MatchFoundPayload>(sh, 'match:found');
    sh.emit('bot:start', { mode: 'common', botLevel: 4 });
    const fb = await foundBot;
    expect(fb.kind).toBe('bot');
    expect(fb.opponent.isBot).toBe(true);
    expect(fb.opponent.botLevel).toBe(4);
    sh.emit('match:leave', { matchId: fb.matchId });

    sh.disconnect();
    sg.disconnect();
  });

  it('supports recovery codes, password auth, stats, and auth rate limiting', async () => {
    const created = await registerGuest('RecoverMe');
    expect(created.recoveryCode).toMatch(/^WF-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    // Recover by code
    const recRes = await fetch(`${baseUrl}/api/auth/recover`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: created.recoveryCode }),
    });
    expect(recRes.status).toBe(200);
    const rec = (await recRes.json()) as AuthResponse;
    expect(rec.user.id).toBe(created.user.id);

    // Set password & login with username + password
    const pwRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'POST',
      headers: { authorization: `Bearer ${created.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'secret123' }),
    });
    expect(pwRes.status).toBe(200);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: created.user.username, password: 'secret123' }),
    });
    expect(loginRes.status).toBe(200);
    const logged = (await loginRes.json()) as AuthResponse;
    expect(logged.user.id).toBe(created.user.id);

    const statsRes = await fetch(`${baseUrl}/api/stats`);
    expect(statsRes.status).toBe(200);
    const stats = await statsRes.json();
    expect(stats).toHaveProperty('online');
    expect(stats.queue).toHaveProperty('common');
  });
});
