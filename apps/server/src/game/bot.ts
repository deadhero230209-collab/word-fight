import {
  botElo,
  getLevel,
  type GameMode,
  type PlayerInfo,
  type ServerEventName,
  type ServerEventPayload,
} from '@wordfight/shared';
import type { Match, SeatHandle, SeatIndex } from './Match';

export interface BotProfile {
  level: number;
  /** words with frequency rank < maxRank; Infinity = the whole mode dictionary */
  maxRank: number;
  wpm: [number, number];
  thinkMs: [number, number];
  /** chance to fail a word of 10+ letters */
  longWordFailChance: number;
}

const COMMON_ALL = 1_000_000; // every ranked (= common) word

const TIERS = [
  { levels: [1, 2], maxRank: 3_000, wpm: [35, 45], think: [2500, 4500], fail: 0.45 },
  { levels: [3, 4], maxRank: 8_000, wpm: [50, 65], think: [1800, 3200], fail: 0.3 },
  { levels: [5, 6], maxRank: 15_000, wpm: [65, 80], think: [1200, 2400], fail: 0.18 },
  { levels: [7, 8], maxRank: COMMON_ALL, wpm: [80, 95], think: [900, 1800], fail: 0.1 },
  { levels: [9, 10], maxRank: Infinity, wpm: [95, 115], think: [500, 1200], fail: 0.03 },
] as const;

/**
 * Within a tier the odd level takes the weaker half of the ranges
 * (slower typing, longer thinking), the even level the stronger half.
 */
export function botProfile(levelRaw: number): BotProfile {
  const level = Math.min(10, Math.max(1, Math.round(levelRaw)));
  const tier = TIERS.find((t) => (t.levels as readonly number[]).includes(level))!;
  const strong = level % 2 === 0;
  const half = (r: readonly [number, number], higherIsBetter: boolean): [number, number] => {
    const mid = (r[0] + r[1]) / 2;
    const better = higherIsBetter ? [mid, r[1]] : [r[0], mid];
    const worse = higherIsBetter ? [r[0], mid] : [mid, r[1]];
    return (strong ? better : worse) as [number, number];
  };
  return {
    level,
    maxRank: tier.maxRank,
    wpm: half(tier.wpm, true),
    thinkMs: half(tier.think, false),
    longWordFailChance: tier.fail,
  };
}

const BOT_NAMES = ['Ada', 'Turing', 'Lexa', 'Webster', 'Oxford', 'Collins', 'Scrabbler', 'Murray', 'Roget', 'Johnson'];

export function botPlayerInfo(level: number, mode: GameMode): PlayerInfo {
  const elo = botElo(level);
  return {
    id: `bot:${mode}:${level}`,
    username: `${BOT_NAMES[level - 1] ?? 'Bot'} Bot`,
    elo,
    level: getLevel(elo),
    isBot: true,
    botLevel: level,
  };
}

const rand = (r: [number, number], random: () => number) => r[0] + random() * (r[1] - r[0]);

export interface BotPlan {
  word: string | null;
  thinkMs: number;
  charMs: number;
  totalMs: number;
  willFail: boolean;
}

/**
 * Plans the bot's answer for a round:
 * totalMs = thinkTimeMs * (1 + L * 0.12) + (L / charsPerSecond) * 1000 + jitter
 */
export function planAnswer(
  profile: BotProfile,
  length: number,
  pickWord: () => string | null,
  random: () => number = Math.random,
): BotPlan {
  const word = pickWord();
  const think = rand(profile.thinkMs, random) * (1 + length * 0.12);
  const cps = (rand(profile.wpm, random) * 5) / 60;
  const charMs = 1000 / cps;
  const jitter = -250 + random() * 700;
  const totalMs = Math.max(150, think + length * charMs + jitter);
  const willFail = !word || (length >= 10 && random() < profile.longWordFailChance);
  return { word, thinkMs: Math.max(100, think + jitter), charMs, totalMs, willFail };
}

/**
 * Server-side bot that plugs into a Match exactly like a human seat: it receives the same
 * server events and answers through Match.typing / Match.submit.
 */
export class BotController {
  readonly profile: BotProfile;
  readonly info: PlayerInfo;
  private match: Match | null = null;
  private seat: SeatIndex = 1;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private currentWord: string | null = null;
  private done = false;

  constructor(
    level: number,
    private readonly mode: GameMode,
    private readonly random: () => number = Math.random,
  ) {
    this.profile = botProfile(level);
    this.info = botPlayerInfo(this.profile.level, mode);
  }

  attach(match: Match, seat: SeatIndex) {
    this.match = match;
    this.seat = seat;
  }

  seatHandle(): SeatHandle {
    return {
      info: this.info,
      userId: null,
      send: <E extends ServerEventName>(event: E, payload: ServerEventPayload<E>) =>
        this.onEvent(event, payload),
    };
  }

  private clear() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  private later(ms: number, fn: () => void) {
    this.timers.push(setTimeout(fn, ms));
  }

  private onEvent<E extends ServerEventName>(event: E, payload: ServerEventPayload<E>) {
    switch (event) {
      case 'round:start': {
        const p = payload as ServerEventPayload<'round:start'>;
        this.clear();
        this.done = false;
        this.playRound(p.targetLength, p.durationMs, 0);
        break;
      }
      case 'word:accepted': {
        const p = payload as ServerEventPayload<'word:accepted'>;
        const mine = (p.by === 'p1' ? 0 : 1) === this.seat;
        if (mine) {
          this.done = true;
          this.clear();
        } else if (!this.done && p.word === this.currentWord && this.match) {
          // Opponent took our word — "realise" it and think of another one.
          this.clear();
          const elapsed = Date.now() - this.match.roundStartedAt;
          const remaining = this.match.roundDurationMs - elapsed;
          this.playRound(this.match.targetLength, remaining, 400 + this.random() * 600);
        }
        break;
      }
      case 'round:result':
      case 'match:end':
        this.done = true;
        this.clear();
        break;
      default:
        break;
    }
  }

  private playRound(length: number, remainingMs: number, extraDelayMs: number) {
    const match = this.match;
    if (!match) return;
    const plan = planAnswer(
      this.profile,
      length,
      () =>
        match.dict.randomWord(length, this.profile.maxRank, (w) => match.canAccept(this.seat, w), this.random),
      this.random,
    );
    this.currentWord = plan.word;
    const startTyping = extraDelayMs + plan.thinkMs;
    const finishAt = extraDelayMs + plan.totalMs;

    // How many letters the bot gets through before giving up / time running out
    const failAtChar = plan.willFail ? Math.max(1, Math.floor(length * (0.3 + this.random() * 0.5))) : length;
    let at = startTyping;
    for (let c = 1; c <= length; c++) {
      at += plan.charMs * (0.75 + this.random() * 0.5);
      if (c > failAtChar || at >= remainingMs) break;
      const typed = c;
      this.later(at, () => !this.done && match.typing(this.seat, typed));
    }
    const submitAt = Math.max(at + 80 + this.random() * 200, finishAt);
    if (plan.willFail || !plan.word || submitAt >= remainingMs) return;
    const word = plan.word;
    this.later(submitAt, () => {
      if (this.done || match.finished) return;
      const timings = Array.from({ length: Math.max(0, word.length - 1) }, () =>
        Math.round(plan.charMs * (0.7 + this.random() * 0.6)),
      );
      match.submit(this.seat, word, timings);
    });
  }

  dispose() {
    this.done = true;
    this.clear();
  }
}
