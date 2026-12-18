import {
  MATCH_DEFAULTS,
  type EloChange,
  type GameMode,
  type MatchEndPayload,
  type MatchEndReason,
  type MatchFoundPayload,
  type MatchKind,
  type MatchPhase,
  type MatchSettings,
  type MatchStatePayload,
  type MatchWordEntry,
  type PlayerInfo,
  type RoundConstraint,
  type RoundStartPayload,
  type Seat,
  type ServerEventName,
  type ServerEventPayload,
} from '@wordfight/shared';
import type { Dictionary } from '../dictionary/Dictionary';
import { checkTimings, RateLimiter } from './anticheat';
import { normalizeWord, pickRoundConstraint, validateWord } from './rules';

export type SeatIndex = 0 | 1;

export interface SeatHandle {
  info: PlayerInfo;
  /** null for bots */
  userId: string | null;
  send<E extends ServerEventName>(event: E, payload: ServerEventPayload<E>): void;
}

export interface MatchSummary {
  matchId: string;
  mode: GameMode;
  kind: MatchKind;
  players: [PlayerInfo, PlayerInfo];
  userIds: [string | null, string | null];
  winner: SeatIndex;
  reason: MatchEndReason;
  score: [number, number];
  hp: [number, number];
  marginRatio: number;
  words: MatchWordEntry[];
  maxWordLength: number;
  startedAt: Date;
  endedAt: Date;
}

export interface MatchResolution {
  elo: [EloChange | null, EloChange | null] | null;
}

export interface MatchOptions {
  id: string;
  mode: GameMode;
  kind: MatchKind;
  dict: Dictionary;
  settings: MatchSettings;
  seats: [SeatHandle, SeatHandle];
  /** Persist result / apply ratings. Called once, synchronously, before match:end is sent. */
  resolve?: (summary: MatchSummary) => MatchResolution;
  onClosed?: (match: Match) => void;
  random?: () => number;
  countdownMs?: number;
  intermissionMs?: number;
  /** extra time the server accepts after the visible timer (network latency) */
  latencyGraceMs?: number;
  /** disable keystroke heuristics (tests) */
  skipAntiCheat?: boolean;
  /** enable random per-round letter constraints (default true) */
  enableConstraints?: boolean;
}

const seatKey = (i: SeatIndex): Seat => (i === 0 ? 'p1' : 'p2');

export class Match {
  readonly id: string;
  readonly mode: GameMode;
  readonly kind: MatchKind;
  readonly settings: MatchSettings;
  readonly seats: [SeatHandle, SeatHandle];
  readonly startedAt = new Date();

  phase: MatchPhase = 'countdown';
  round = 0;
  targetLength = 0;
  suddenDeath = false;
  constraint: RoundConstraint | null = null;
  roundDurationMs = 0;
  roundStartedAt = 0;

  score: [number, number] = [0, 0];
  hp: [number, number];
  readonly used = new Set<string>();
  readonly ownWords: [string[], string[]] = [[], []];
  readonly words: MatchWordEntry[] = [];
  private submitted: [MatchWordEntry | null, MatchWordEntry | null] = [null, null];
  private firstScorer: SeatIndex | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly limiters = [new RateLimiter(5, 1000), new RateLimiter(5, 1000)];
  readonly connected: [boolean, boolean] = [true, true];
  private readonly random: () => number;
  private readonly countdownMs: number;
  private readonly intermissionMs: number;
  private readonly latencyGraceMs: number;

  constructor(private readonly opts: MatchOptions) {
    this.id = opts.id;
    this.mode = opts.mode;
    this.kind = opts.kind;
    this.settings = opts.settings;
    this.seats = opts.seats;
    this.hp = [opts.settings.hp, opts.settings.hp];
    this.random = opts.random ?? Math.random;
    this.countdownMs = opts.countdownMs ?? MATCH_DEFAULTS.countdownMs;
    this.intermissionMs = opts.intermissionMs ?? MATCH_DEFAULTS.intermissionMs;
    this.latencyGraceMs = opts.latencyGraceMs ?? 250;
  }

  get dict(): Dictionary {
    return this.opts.dict;
  }

  get finished(): boolean {
    return this.phase === 'finished';
  }

  seatOfUser(userId: string): SeatIndex | null {
    if (this.seats[0].userId === userId) return 0;
    if (this.seats[1].userId === userId) return 1;
    return null;
  }

  private emit<E extends ServerEventName>(i: SeatIndex, event: E, payload: ServerEventPayload<E>) {
    this.seats[i].send(event, payload);
  }

  private broadcast<E extends ServerEventName>(event: E, payload: ServerEventPayload<E>) {
    this.emit(0, event, payload);
    this.emit(1, event, payload);
  }

  foundPayload(i: SeatIndex): MatchFoundPayload {
    return {
      matchId: this.id,
      mode: this.mode,
      kind: this.kind,
      youAre: seatKey(i),
      you: this.seats[i].info,
      opponent: this.seats[i === 0 ? 1 : 0].info,
      settings: this.settings,
      startsInMs: this.countdownMs,
    };
  }

  start(): void {
    this.emit(0, 'match:found', this.foundPayload(0));
    this.emit(1, 'match:found', this.foundPayload(1));
    this.timer = setTimeout(() => this.startRound(), this.countdownMs);
  }

  /** Length rule: start → +1 per round up to the ceiling, then Sudden Death (random 8–15). */
  private nextLength(): { length: number; suddenDeath: boolean } {
    const s = this.settings;
    const base = s.startLength + this.round - 1;
    if (base <= s.lengthCeiling) return { length: base, suddenDeath: false };
    const max = Math.min(s.suddenDeathMax, s.lengthCeiling);
    const min = Math.min(s.suddenDeathMin, max);
    return { length: min + Math.floor(this.random() * (max - min + 1)), suddenDeath: true };
  }

  private roundPayload(): RoundStartPayload {
    return {
      round: this.round,
      targetLength: this.targetLength,
      durationMs: this.roundDurationMs,
      suddenDeath: this.suddenDeath,
      constraint: this.constraint,
    };
  }

  private startRound(): void {
    if (this.finished) return;
    this.round += 1;
    const { length, suddenDeath } = this.nextLength();
    this.targetLength = length;
    this.suddenDeath = suddenDeath;
    this.constraint =
      this.opts.enableConstraints === false
        ? null
        : pickRoundConstraint(length, this.dict, this.used, this.constraint, this.random);
    this.roundDurationMs = suddenDeath ? this.settings.suddenDeathMs : this.settings.roundMs;
    this.submitted = [null, null];
    this.firstScorer = null;
    this.phase = 'round';
    this.roundStartedAt = Date.now();
    this.broadcast('round:start', this.roundPayload());
    this.timer = setTimeout(() => this.endRound(), this.roundDurationMs + this.latencyGraceMs);
  }

  /** Would this word be accepted for the seat right now? (used by bots) */
  canAccept(i: SeatIndex, word: string): boolean {
    if (this.phase !== 'round' || this.submitted[i]) return false;
    return (
      validateWord(word, {
        targetLength: this.targetLength,
        has: (w) => this.dict.has(w),
        used: this.used,
        ownWords: this.ownWords[i],
        constraint: this.constraint,
      }) === null
    );
  }

  typing(i: SeatIndex, length: number): void {
    if (this.phase !== 'round' || this.submitted[i]) return;
    const len = Math.max(0, Math.min(64, Math.floor(Number(length) || 0)));
    this.emit(i === 0 ? 1 : 0, 'opponent:typing', { length: len });
  }

  submit(i: SeatIndex, rawWord: string, timings: unknown): void {
    const word = normalizeWord(rawWord).slice(0, 64);
    if (this.phase !== 'round') {
      this.emit(i, 'word:rejected', { reason: 'ROUND_CLOSED', word });
      return;
    }
    if (this.submitted[i]) {
      this.emit(i, 'word:rejected', { reason: 'ALREADY_SUBMITTED', word });
      return;
    }
    if (!this.limiters[i].hit()) {
      this.emit(i, 'word:rejected', { reason: 'RATE_LIMITED', word });
      return;
    }
    const reason = validateWord(word, {
      targetLength: this.targetLength,
      has: (w) => this.dict.has(w),
      used: this.used,
      ownWords: this.ownWords[i],
      constraint: this.constraint,
    });
    if (reason) {
      this.emit(i, 'word:rejected', { reason, word });
      return;
    }
    const elapsedMs = Math.max(0, Date.now() - this.roundStartedAt);
    if (
      !this.opts.skipAntiCheat &&
      !this.seats[i].info.isBot &&
      !checkTimings(word, timings, elapsedMs).ok
    ) {
      this.emit(i, 'word:rejected', { reason: 'SUSPICIOUS_INPUT', word });
      return;
    }

    const entry: MatchWordEntry = {
      round: this.round,
      by: seatKey(i),
      word,
      length: word.length,
      responseMs: Math.min(this.roundDurationMs, elapsedMs),
    };
    this.used.add(word);
    this.ownWords[i].push(word);
    this.words.push(entry);
    this.submitted[i] = entry;

    let scored = false;
    if (this.firstScorer === null) {
      this.firstScorer = i;
      this.score[i] += 1;
      scored = true;
    }
    this.broadcast('word:accepted', {
      by: entry.by,
      word,
      responseMs: entry.responseMs,
      scored,
      scoreP1: this.score[0],
      scoreP2: this.score[1],
    });

    if (this.score[i] >= this.settings.targetScore || (this.submitted[0] && this.submitted[1])) {
      this.endRound();
    }
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private endRound(): void {
    if (this.phase !== 'round') return;
    this.clearTimer();
    const reachedTarget = this.score.some((s) => s >= this.settings.targetScore);
    const hpLost: Seat[] = [];
    if (!reachedTarget) {
      for (const i of [0, 1] as SeatIndex[]) {
        if (!this.submitted[i]) {
          this.hp[i] = Math.max(0, this.hp[i] - 1);
          hpLost.push(seatKey(i));
        }
      }
    }
    const winner = this.firstScorer === null ? null : seatKey(this.firstScorer);
    const words: Partial<Record<Seat, string>> = {};
    if (this.submitted[0]) words.p1 = this.submitted[0].word;
    if (this.submitted[1]) words.p2 = this.submitted[1].word;
    this.phase = 'intermission';
    this.broadcast('round:result', {
      round: this.round,
      winner,
      word: this.firstScorer === null ? null : this.submitted[this.firstScorer]!.word,
      words,
      scoreP1: this.score[0],
      scoreP2: this.score[1],
      hpP1: this.hp[0],
      hpP2: this.hp[1],
      hpLost,
    });

    if (reachedTarget) return this.finish('score');
    if (this.hp[0] === 0 || this.hp[1] === 0) return this.finish('hp');
    this.timer = setTimeout(() => this.startRound(), this.intermissionMs);
  }

  forfeit(i: SeatIndex, reason: 'forfeit' | 'disconnect' = 'forfeit'): void {
    if (this.finished) return;
    this.finish(reason, i);
  }

  setConnected(i: SeatIndex, connected: boolean, graceMs: number): void {
    this.connected[i] = connected;
    this.emit(i === 0 ? 1 : 0, 'opponent:connection', { connected, graceMs });
  }

  private pickWinner(reason: MatchEndReason, loser?: SeatIndex): SeatIndex {
    if (loser !== undefined) return loser === 0 ? 1 : 0;
    if (reason === 'score') return this.score[0] >= this.settings.targetScore ? 0 : 1;
    if (this.hp[0] > 0 && this.hp[1] === 0) return 0;
    if (this.hp[1] > 0 && this.hp[0] === 0) return 1;
    if (this.score[0] !== this.score[1]) return this.score[0] > this.score[1] ? 0 : 1;
    const total = (s: Seat) =>
      this.words.filter((w) => w.by === s).reduce((a, w) => a + w.responseMs, 0);
    return total('p1') <= total('p2') ? 0 : 1;
  }

  private finish(reason: MatchEndReason, loser?: SeatIndex): void {
    this.clearTimer();
    this.phase = 'finished';
    const winner = this.pickWinner(reason, loser);

    let marginRatio: number;
    if (reason === 'forfeit' || reason === 'disconnect') marginRatio = 1;
    else if (reason === 'score')
      marginRatio = Math.abs(this.score[0] - this.score[1]) / Math.max(1, this.settings.targetScore);
    else marginRatio = Math.abs(this.hp[0] - this.hp[1]) / Math.max(1, this.settings.hp);
    marginRatio = Math.min(1, marginRatio);

    const summary: MatchSummary = {
      matchId: this.id,
      mode: this.mode,
      kind: this.kind,
      players: [this.seats[0].info, this.seats[1].info],
      userIds: [this.seats[0].userId, this.seats[1].userId],
      winner,
      reason,
      score: [...this.score],
      hp: [...this.hp],
      marginRatio,
      words: [...this.words],
      maxWordLength: this.words.reduce((m, w) => Math.max(m, w.length), 0),
      startedAt: this.startedAt,
      endedAt: new Date(),
    };

    let resolution: MatchResolution = { elo: null };
    try {
      resolution = this.opts.resolve?.(summary) ?? resolution;
    } catch (err) {
      console.error(`[match ${this.id}] resolve failed`, err);
    }

    const elo = resolution.elo
      ? {
          ...(resolution.elo[0] ? { p1: resolution.elo[0] } : {}),
          ...(resolution.elo[1] ? { p2: resolution.elo[1] } : {}),
        }
      : null;

    for (const i of [0, 1] as SeatIndex[]) {
      const mine = resolution.elo?.[i] ?? null;
      const payload: MatchEndPayload = {
        matchId: this.id,
        mode: this.mode,
        kind: this.kind,
        youAre: seatKey(i),
        winnerId: this.seats[winner].info.id,
        winner: seatKey(winner),
        reason,
        scoreP1: this.score[0],
        scoreP2: this.score[1],
        hpP1: this.hp[0],
        hpP2: this.hp[1],
        maxWordLength: summary.maxWordLength,
        eloDelta: mine ? mine.delta : null,
        newElo: mine ? mine.after : null,
        elo,
        words: summary.words,
        players: { p1: this.seats[0].info, p2: this.seats[1].info },
        settings: this.settings,
      };
      this.emit(i, 'match:end', payload);
    }
    this.opts.onClosed?.(this);
  }

  snapshot(i: SeatIndex): MatchStatePayload {
    return {
      found: { ...this.foundPayload(i), startsInMs: 0 },
      phase: this.phase,
      round: this.round > 0 ? this.roundPayload() : null,
      roundElapsedMs: this.phase === 'round' ? Date.now() - this.roundStartedAt : 0,
      scoreP1: this.score[0],
      scoreP2: this.score[1],
      hpP1: this.hp[0],
      hpP2: this.hp[1],
      words: [...this.words],
      submitted: { p1: !!this.submitted[0], p2: !!this.submitted[1] },
      opponentConnected: this.connected[i === 0 ? 1 : 0],
    };
  }

  /** Stop all timers without emitting anything (server shutdown / tests). */
  dispose(): void {
    this.clearTimer();
    this.phase = 'finished';
  }
}
