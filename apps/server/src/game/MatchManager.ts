import { randomUUID, randomBytes } from 'node:crypto';
import type { Server } from 'socket.io';
import {
  calculateMatchElo,
  CALIBRATION_MATCHES,
  getLevel,
  MATCH_DEFAULTS,
  MODE_CONFIG,
  PRIVATE_LIMITS,
  type ClientToServerEvents,
  type EloChange,
  type GameMode,
  type MatchKind,
  type MatchSettings,
  type PlayerInfo,
  type PrivateRoomSettings,
  type RoomInfoDto,
  type ServerToClientEvents,
} from '@wordfight/shared';
import type { Dictionaries } from '../dictionary/Dictionary';
import type { Store } from '../store/Store';
import { BotController } from './bot';
import { Match, type MatchResolution, type MatchSummary, type SeatHandle, type SeatIndex } from './Match';
import { Matchmaker, searchWindow } from './Matchmaker';

type IO = Server<ClientToServerEvents, ServerToClientEvents>;

interface Room {
  code: string;
  hostId: string;
  mode: GameMode;
  settings: PrivateRoomSettings;
  createdAt: number;
}

const ROOM_TTL_MS = 30 * 60_000;

export function defaultSettings(mode: GameMode): MatchSettings {
  return {
    roundMs: MATCH_DEFAULTS.roundMs,
    suddenDeathMs: MATCH_DEFAULTS.suddenDeathMs,
    hp: MATCH_DEFAULTS.hp,
    targetScore: MATCH_DEFAULTS.targetScore,
    startLength: MATCH_DEFAULTS.startLength,
    lengthCeiling: MODE_CONFIG[mode].lengthCeiling,
    suddenDeathMin: MATCH_DEFAULTS.suddenDeathMin,
    suddenDeathMax: MATCH_DEFAULTS.suddenDeathMax,
  };
}

const clampInt = (v: unknown, lim: { min: number; max: number; default: number }) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(lim.max, Math.max(lim.min, n)) : lim.default;
};

export function sanitizeRoomSettings(s: Partial<PrivateRoomSettings> | undefined): PrivateRoomSettings {
  return {
    roundSeconds: clampInt(s?.roundSeconds, PRIVATE_LIMITS.roundSeconds),
    hp: clampInt(s?.hp, PRIVATE_LIMITS.hp),
    startLength: clampInt(s?.startLength, PRIVATE_LIMITS.startLength),
    targetScore: clampInt(s?.targetScore, PRIVATE_LIMITS.targetScore),
  };
}

export class MatchManager {
  readonly matchmaker = new Matchmaker();
  private readonly matches = new Map<string, Match>();
  private readonly userMatch = new Map<string, string>();
  private readonly bots = new Map<string, BotController>();
  private readonly graceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly rooms = new Map<string, Room>();
  private readonly connections = new Map<string, number>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly io: IO,
    private readonly store: Store,
    private readonly dicts: Dictionaries,
  ) {}

  startMatchmaking(intervalMs = 1000) {
    this.tickTimer = setInterval(() => this.tick(), intervalMs);
  }

  stop() {
    if (this.tickTimer) clearInterval(this.tickTimer);
    for (const m of this.matches.values()) m.dispose();
    for (const b of this.bots.values()) b.dispose();
    for (const t of this.graceTimers.values()) clearTimeout(t);
  }

  get activeMatches() {
    return this.matches.size;
  }

  private toUser(userId: string) {
    return this.io.to(`user:${userId}`);
  }

  private playerInfo(userId: string, mode: GameMode): PlayerInfo {
    const user = this.store.getUser(userId)!;
    const r = this.store.getRating(userId, mode);
    return { id: user.id, username: user.username, elo: r.elo, level: getLevel(r.elo), isBot: false };
  }

  private humanSeat(userId: string, mode: GameMode): SeatHandle {
    return {
      info: this.playerInfo(userId, mode),
      userId,
      send: (event, payload) => {
        // typed per-event emit
        (this.toUser(userId).emit as (e: string, p: unknown) => void)(event, payload);
      },
    };
  }

  isBusy(userId: string): boolean {
    return this.userMatch.has(userId);
  }

  matchOf(userId: string): Match | null {
    const id = this.userMatch.get(userId);
    return id ? (this.matches.get(id) ?? null) : null;
  }

  // ------------------------------------------------------------------ creation

  private createMatch(kind: MatchKind, mode: GameMode, seats: [SeatHandle, SeatHandle], settings: MatchSettings, bot?: BotController) {
    const id = randomUUID();
    const match = new Match({
      id,
      mode,
      kind,
      dict: this.dicts[mode],
      settings,
      seats,
      resolve: (s) => this.resolve(s),
      onClosed: (m) => this.onClosed(m),
    });
    if (bot) {
      bot.attach(match, 1);
      this.bots.set(id, bot);
    }
    this.matches.set(id, match);
    for (const s of seats) if (s.userId) {
      this.userMatch.set(s.userId, id);
      this.matchmaker.leave(s.userId);
      this.closeRoomsOf(s.userId, 'match-started');
    }
    match.start();
    return match;
  }

  startRanked(userA: string, userB: string, mode: GameMode) {
    // random seat order
    const [a, b] = Math.random() < 0.5 ? [userA, userB] : [userB, userA];
    return this.createMatch('ranked', mode, [this.humanSeat(a, mode), this.humanSeat(b, mode)], defaultSettings(mode));
  }

  startBot(userId: string, mode: GameMode, level: number) {
    if (this.isBusy(userId)) return null;
    const bot = new BotController(level, mode);
    return this.createMatch('bot', mode, [this.humanSeat(userId, mode), bot.seatHandle()], defaultSettings(mode), bot);
  }

  // ------------------------------------------------------------------ queue

  joinQueue(userId: string, mode: GameMode) {
    if (this.isBusy(userId)) return;
    const r = this.store.getRating(userId, mode);
    this.matchmaker.join(userId, mode, r.elo);
    this.emitQueueStatus(userId);
  }

  leaveQueue(userId: string) {
    this.matchmaker.leave(userId);
    this.emitQueueStatus(userId);
  }

  private emitQueueStatus(userId: string, now = Date.now()) {
    const e = this.matchmaker.entryOf(userId);
    this.toUser(userId).emit('queue:status', {
      inQueue: !!e,
      mode: e?.mode ?? null,
      waitingMs: e ? now - e.joinedAt : 0,
      window: e ? searchWindow(now - e.joinedAt) : 0,
      playersInQueue: e ? this.matchmaker.size(e.mode) : 0,
    });
  }

  private tick() {
    const now = Date.now();
    for (const [a, b] of this.matchmaker.tick(now)) {
      if (this.isBusy(a.userId) || this.isBusy(b.userId)) continue;
      this.startRanked(a.userId, b.userId, a.mode);
    }
    // status updates for everybody still waiting
    for (const id of this.connections.keys()) {
      if (this.matchmaker.entryOf(id)) this.emitQueueStatus(id, now);
    }
    // expire stale rooms
    for (const [code, room] of this.rooms) {
      if (now - room.createdAt > ROOM_TTL_MS) this.closeRoom(code, 'expired');
    }
  }

  // ------------------------------------------------------------------ private rooms

  createRoom(userId: string, mode: GameMode, raw: Partial<PrivateRoomSettings>): string {
    this.closeRoomsOf(userId, 'replaced');
    this.matchmaker.leave(userId);
    let code: string;
    do code = randomBytes(4).toString('base64url').replace(/[-_]/g, 'x').slice(0, 6).toUpperCase();
    while (this.rooms.has(code));
    this.rooms.set(code, { code, hostId: userId, mode, settings: sanitizeRoomSettings(raw), createdAt: Date.now() });
    return code;
  }

  roomInfo(code: string): RoomInfoDto | null {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return null;
    return { code: room.code, mode: room.mode, host: this.store.getUser(room.hostId)?.username ?? '?', settings: room.settings };
  }

  joinRoom(userId: string, codeRaw: string): string | null {
    const code = String(codeRaw ?? '').toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return 'Комната не найдена или уже закрыта';
    if (room.hostId === userId) return 'Это ваша комната — отправьте ссылку другу';
    if (this.isBusy(userId) || this.isBusy(room.hostId)) return 'Игрок уже в матче';
    if (!this.connections.get(room.hostId)) return 'Создатель комнаты не в сети';
    this.rooms.delete(code);
    const settings: MatchSettings = {
      ...defaultSettings(room.mode),
      roundMs: room.settings.roundSeconds * 1000,
      suddenDeathMs: Math.min(room.settings.roundSeconds * 1000, MATCH_DEFAULTS.suddenDeathMs),
      hp: room.settings.hp,
      targetScore: room.settings.targetScore,
      startLength: room.settings.startLength,
    };
    this.createMatch('private', room.mode, [this.humanSeat(room.hostId, room.mode), this.humanSeat(userId, room.mode)], settings);
    return null;
  }

  closeRoomsOf(userId: string, reason: string) {
    for (const [code, room] of this.rooms) if (room.hostId === userId) this.closeRoom(code, reason);
  }

  private closeRoom(code: string, reason: string) {
    const room = this.rooms.get(code);
    if (!room) return;
    this.rooms.delete(code);
    if (reason !== 'match-started') this.toUser(room.hostId).emit('room:closed', { code, reason });
  }

  // ------------------------------------------------------------------ in-match actions

  private seatFor(userId: string, matchId: string): { match: Match; seat: SeatIndex } | null {
    const match = this.matches.get(matchId);
    if (!match || match.finished) return null;
    const seat = match.seatOfUser(userId);
    return seat === null ? null : { match, seat };
  }

  typing(userId: string, matchId: string, length: number) {
    const s = this.seatFor(userId, matchId);
    if (s) s.match.typing(s.seat, length);
  }

  submit(userId: string, matchId: string, word: string, timings: unknown) {
    const s = this.seatFor(userId, matchId);
    if (s) s.match.submit(s.seat, word, timings);
  }

  leaveMatch(userId: string, matchId: string) {
    const s = this.seatFor(userId, matchId);
    if (s) s.match.forfeit(s.seat, 'forfeit');
  }

  resync(userId: string) {
    const match = this.matchOf(userId);
    if (!match || match.finished) return;
    const seat = match.seatOfUser(userId)!;
    this.toUser(userId).emit('match:state', match.snapshot(seat));
  }

  // ------------------------------------------------------------------ connections

  onConnected(userId: string) {
    this.connections.set(userId, (this.connections.get(userId) ?? 0) + 1);
    const t = this.graceTimers.get(userId);
    if (t) {
      clearTimeout(t);
      this.graceTimers.delete(userId);
    }
    const match = this.matchOf(userId);
    if (match && !match.finished) {
      const seat = match.seatOfUser(userId)!;
      if (!match.connected[seat]) match.setConnected(seat, true, 0);
      this.resync(userId);
    }
  }

  onDisconnected(userId: string) {
    const left = (this.connections.get(userId) ?? 1) - 1;
    if (left > 0) {
      this.connections.set(userId, left);
      return;
    }
    this.connections.delete(userId);
    this.matchmaker.leave(userId);
    this.closeRoomsOf(userId, 'host-left');
    const match = this.matchOf(userId);
    if (match && !match.finished) {
      const seat = match.seatOfUser(userId)!;
      const grace = MATCH_DEFAULTS.reconnectGraceMs;
      match.setConnected(seat, false, grace);
      this.graceTimers.set(
        userId,
        setTimeout(() => {
          this.graceTimers.delete(userId);
          if (!this.connections.get(userId)) match.forfeit(seat, 'disconnect');
        }, grace),
      );
    }
  }

  // ------------------------------------------------------------------ results

  private resolve(s: MatchSummary): MatchResolution {
    let elo: [EloChange | null, EloChange | null] | null = null;
    const [u1, u2] = s.userIds;

    if (s.kind === 'ranked' && u1 && u2) {
      const r1 = this.store.getRating(u1, s.mode);
      const r2 = this.store.getRating(u2, s.mode);
      const calib1 = r1.matchesPlayed < CALIBRATION_MATCHES;
      const calib2 = r2.matchesPlayed < CALIBRATION_MATCHES;
      const res = calculateMatchElo({
        ratingA: r1.elo,
        ratingB: r2.elo,
        scoreA: s.score[0],
        scoreB: s.score[1],
        maxScore: MATCH_DEFAULTS.targetScore,
        marginRatio: s.marginRatio,
        winner: s.winner === 0 ? 'A' : 'B',
        isCalibrationA: calib1,
        isCalibrationB: calib2,
      });
      const apply = (r: typeof r1, newElo: number, won: boolean) => {
        r.elo = newElo;
        r.matchesPlayed += 1;
        if (won) {
          r.wins += 1;
          r.currentStreak = r.currentStreak >= 0 ? r.currentStreak + 1 : 1;
        } else {
          r.losses += 1;
          r.currentStreak = r.currentStreak <= 0 ? r.currentStreak - 1 : -1;
        }
        r.bestElo = Math.max(r.bestElo, newElo);
        this.store.saveRating(r);
      };
      const before1 = r1.elo;
      const before2 = r2.elo;
      apply(r1, res.newRatingA, s.winner === 0);
      apply(r2, res.newRatingB, s.winner === 1);
      elo = [
        { before: before1, after: res.newRatingA, delta: res.deltaA, base: res.breakdownA.base, margin: res.breakdownA.margin, multiplier: res.marginMultiplier, calibration: calib1 },
        { before: before2, after: res.newRatingB, delta: res.deltaB, base: res.breakdownB.base, margin: res.breakdownB.margin, multiplier: res.marginMultiplier, calibration: calib2 },
      ];
    }

    this.store.saveMatch({
      id: s.matchId,
      mode: s.mode,
      kind: s.kind,
      botLevel: s.players[1].isBot ? (s.players[1].botLevel ?? null) : null,
      player1Id: u1,
      player2Id: u2,
      player1Name: s.players[0].username,
      player2Name: s.players[1].username,
      winnerSeat: s.winner === 0 ? 'p1' : 'p2',
      reason: s.reason,
      scoreP1: s.score[0],
      scoreP2: s.score[1],
      hpP1: s.hp[0],
      hpP2: s.hp[1],
      maxWordLength: s.maxWordLength,
      eloDeltaP1: elo?.[0]?.delta ?? 0,
      eloDeltaP2: elo?.[1]?.delta ?? 0,
      eloAfterP1: elo?.[0]?.after ?? null,
      eloAfterP2: elo?.[1]?.after ?? null,
      startedAt: s.startedAt.toISOString(),
      endedAt: s.endedAt.toISOString(),
      words: s.words,
    });
    return { elo };
  }

  private onClosed(match: Match) {
    this.bots.get(match.id)?.dispose();
    this.bots.delete(match.id);
    for (const s of match.seats) {
      if (s.userId && this.userMatch.get(s.userId) === match.id) {
        this.userMatch.delete(s.userId);
        const t = this.graceTimers.get(s.userId);
        if (t) clearTimeout(t);
        this.graceTimers.delete(s.userId);
      }
    }
    this.matches.delete(match.id);
  }
}
