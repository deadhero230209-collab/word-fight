import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  CALIBRATION_MATCHES,
  getLevel,
  MODES,
  START_ELO,
  type GameMode,
  type LeaderboardEntryDto,
  type MatchEndReason,
  type MatchKind,
  type MatchSummaryDto,
  type MatchWordEntry,
  type RatingDto,
  type Seat,
  type UserDto,
  type VocabEntryDto,
  type WordMeaningDto,
} from '@wordfight/shared';

export interface UserRecord {
  id: string;
  username: string;
  token: string;
  recoveryCode: string;
  passwordHash?: string;
  createdAt: string;
}

export interface RatingRecord {
  userId: string;
  mode: GameMode;
  elo: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  currentStreak: number;
  bestElo: number;
  updatedAt: string;
}

export interface MatchRecord {
  id: string;
  mode: GameMode;
  kind: MatchKind;
  botLevel: number | null;
  player1Id: string | null;
  player2Id: string | null;
  player1Name: string;
  player2Name: string;
  winnerSeat: Seat;
  reason: MatchEndReason;
  scoreP1: number;
  scoreP2: number;
  hpP1: number;
  hpP2: number;
  maxWordLength: number;
  eloDeltaP1: number;
  eloDeltaP2: number;
  eloAfterP1: number | null;
  eloAfterP2: number | null;
  startedAt: string;
  endedAt: string;
  words: MatchWordEntry[];
}

export interface CachedWordDefinition {
  phonetic: string | null;
  audioUrl: string | null;
  translationRu: string | null;
  synonymsRu: string[];
  meanings: WordMeaningDto[];
  cachedAt: string;
}

/**
 * Persistence boundary. MVP ships a JSON-file implementation; the interface mirrors the
 * PostgreSQL schema in db/schema.sql so it can be swapped for a Drizzle/Prisma repository.
 */
export interface Store {
  createGuest(username: string, password?: string): UserRecord;
  getUser(id: string): UserRecord | null;
  getUserByToken(token: string): UserRecord | null;
  getUserByUsername(username: string): UserRecord | null;
  getUserByRecoveryCode(code: string): UserRecord | null;
  setPassword(userId: string, password: string): UserRecord | null;
  verifyPassword(user: UserRecord, password: string): boolean;
  getRating(userId: string, mode: GameMode): RatingRecord;
  saveRating(r: RatingRecord): void;
  saveMatch(m: MatchRecord): void;
  matchesOf(userId: string, opts?: { mode?: GameMode; limit?: number }): MatchRecord[];
  recentRankedMatchesBetween(u1: string, u2: string, sinceMs: number): number;
  getMatch(id: string): MatchRecord | null;
  leaderboard(mode: GameMode, limit: number): LeaderboardEntryDto[];
  topToday(mode: GameMode, limit: number): LeaderboardEntryDto[];
  getVocab(userId: string): VocabEntryDto[];
  addVocab(userId: string, entry: Omit<VocabEntryDto, 'addedAt'>): VocabEntryDto[];
  removeVocab(userId: string, word: string): VocabEntryDto[];
  getCachedDefinition(word: string): CachedWordDefinition | null;
  saveCachedDefinition(word: string, def: CachedWordDefinition): void;
  flush(): void;
}

interface DbShape {
  users: Record<string, UserRecord>;
  ratings: Record<string, RatingRecord>;
  matches: MatchRecord[];
  vocab?: Record<string, VocabEntryDto[]>;
  definitions?: Record<string, CachedWordDefinition>;
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRecoveryCode(): string {
  const bytes = randomBytes(8);
  let s = '';
  for (let i = 0; i < 8; i++) {
    s += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  return `WF-${s.slice(0, 4)}-${s.slice(4, 8)}`;
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function checkPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const derived = scryptSync(password, salt, 32);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function normalizeRecoveryCode(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = clean.startsWith('WF') ? clean.slice(2) : clean;
  if (body.length !== 8) return raw.trim().toUpperCase();
  return `WF-${body.slice(0, 4)}-${body.slice(4, 8)}`;
}

export function toUserDto(u: UserRecord): UserDto {
  return {
    id: u.id,
    username: u.username,
    createdAt: u.createdAt,
    hasPassword: Boolean(u.passwordHash),
  };
}

export function toRatingDto(r: RatingRecord): RatingDto {
  return {
    mode: r.mode,
    elo: r.elo,
    level: getLevel(r.elo),
    matchesPlayed: r.matchesPlayed,
    wins: r.wins,
    losses: r.losses,
    currentStreak: r.currentStreak,
    bestElo: r.bestElo,
    calibrationLeft: Math.max(0, CALIBRATION_MATCHES - r.matchesPlayed),
  };
}

export function toMatchSummaryDto(m: MatchRecord, withWords = false): MatchSummaryDto {
  return {
    id: m.id,
    mode: m.mode,
    kind: m.kind,
    botLevel: m.botLevel,
    reason: m.reason,
    startedAt: m.startedAt,
    endedAt: m.endedAt,
    maxWordLength: m.maxWordLength,
    players: {
      p1: { id: m.player1Id, username: m.player1Name },
      p2: { id: m.player2Id, username: m.player2Name },
    },
    winnerSeat: m.winnerSeat,
    scoreP1: m.scoreP1,
    scoreP2: m.scoreP2,
    hpP1: m.hpP1,
    hpP2: m.hpP2,
    eloDeltaP1: m.eloDeltaP1,
    eloDeltaP2: m.eloDeltaP2,
    ...(withWords ? { words: m.words } : {}),
  };
}

export class JsonStore implements Store {
  private db: DbShape = { users: {}, ratings: {}, matches: [], definitions: {} };
  private tokenIndex = new Map<string, string>();
  private nameIndex = new Map<string, string>();
  private recoveryIndex = new Map<string, string>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  /** file = null → purely in-memory (tests) */
  constructor(private readonly file: string | null) {
    if (file && existsSync(file)) {
      try {
        this.db = JSON.parse(readFileSync(file, 'utf8')) as DbShape;
      } catch (err) {
        console.error(`[store] could not read ${file}, starting empty`, err);
      }
    }
    this.db.definitions ??= {};
    let migrated = false;
    for (const u of Object.values(this.db.users)) {
      if (!u.recoveryCode) {
        u.recoveryCode = this.uniqueRecoveryCode();
        migrated = true;
      }
      this.tokenIndex.set(u.token, u.id);
      this.nameIndex.set(u.username.toLowerCase(), u.id);
      this.recoveryIndex.set(u.recoveryCode, u.id);
    }
    if (migrated) this.scheduleSave();
  }

  private uniqueRecoveryCode(): string {
    let code = makeRecoveryCode();
    while (this.recoveryIndex.has(code)) code = makeRecoveryCode();
    return code;
  }

  private scheduleSave() {
    if (!this.file || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 500);
  }

  flush() {
    if (!this.file) return;
    mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.db));
    renameSync(tmp, this.file);
  }

  createGuest(rawName: string, password?: string): UserRecord {
    const base =
      String(rawName ?? '')
        .trim()
        .replace(/[^\p{L}\p{N}_\-.]/gu, '')
        .slice(0, 20) || 'Player';
    let username = base;
    for (let n = 2; this.nameIndex.has(username.toLowerCase()); n++) username = `${base}${n}`;
    const user: UserRecord = {
      id: randomUUID(),
      username,
      token: randomBytes(24).toString('hex'),
      recoveryCode: this.uniqueRecoveryCode(),
      ...(password ? { passwordHash: hashPassword(password) } : {}),
      createdAt: new Date().toISOString(),
    };
    this.db.users[user.id] = user;
    this.tokenIndex.set(user.token, user.id);
    this.nameIndex.set(username.toLowerCase(), user.id);
    this.recoveryIndex.set(user.recoveryCode, user.id);
    for (const mode of MODES) this.getRating(user.id, mode);
    this.scheduleSave();
    return user;
  }

  getUser(id: string) {
    return this.db.users[id] ?? null;
  }

  getUserByToken(token: string) {
    const id = this.tokenIndex.get(token);
    return id ? this.getUser(id) : null;
  }

  getUserByUsername(username: string) {
    const id = this.nameIndex.get(username.trim().toLowerCase());
    return id ? this.getUser(id) : null;
  }

  getUserByRecoveryCode(rawCode: string) {
    const code = normalizeRecoveryCode(rawCode);
    const id = this.recoveryIndex.get(code);
    return id ? this.getUser(id) : null;
  }

  setPassword(userId: string, password: string): UserRecord | null {
    const user = this.db.users[userId];
    if (!user) return null;
    user.passwordHash = hashPassword(password);
    this.scheduleSave();
    return user;
  }

  verifyPassword(user: UserRecord, password: string): boolean {
    if (!user.passwordHash) return false;
    return checkPassword(password, user.passwordHash);
  }

  getRating(userId: string, mode: GameMode): RatingRecord {
    const key = `${userId}:${mode}`;
    let r = this.db.ratings[key];
    if (!r) {
      r = {
        userId,
        mode,
        elo: START_ELO,
        matchesPlayed: 0,
        wins: 0,
        losses: 0,
        currentStreak: 0,
        bestElo: START_ELO,
        updatedAt: new Date().toISOString(),
      };
      this.db.ratings[key] = r;
      this.scheduleSave();
    }
    return { ...r };
  }

  saveRating(r: RatingRecord) {
    this.db.ratings[`${r.userId}:${r.mode}`] = { ...r, updatedAt: new Date().toISOString() };
    this.scheduleSave();
  }

  saveMatch(m: MatchRecord) {
    this.db.matches.push(m);
    this.scheduleSave();
  }

  matchesOf(userId: string, opts: { mode?: GameMode; limit?: number } = {}) {
    const out: MatchRecord[] = [];
    for (let i = this.db.matches.length - 1; i >= 0; i--) {
      const m = this.db.matches[i];
      if (m.player1Id !== userId && m.player2Id !== userId) continue;
      if (opts.mode && m.mode !== opts.mode) continue;
      out.push(m);
      if (opts.limit && out.length >= opts.limit) break;
    }
    return out;
  }

  recentRankedMatchesBetween(u1: string, u2: string, sinceMs: number): number {
    let count = 0;
    for (let i = this.db.matches.length - 1; i >= 0; i--) {
      const m = this.db.matches[i];
      const ended = new Date(m.endedAt).getTime();
      if (ended < sinceMs) break;
      if (m.kind !== 'ranked') continue;
      const samePair =
        (m.player1Id === u1 && m.player2Id === u2) || (m.player1Id === u2 && m.player2Id === u1);
      if (samePair) count++;
    }
    return count;
  }

  getMatch(id: string) {
    return this.db.matches.find((m) => m.id === id) ?? null;
  }

  leaderboard(mode: GameMode, limit: number): LeaderboardEntryDto[] {
    return Object.values(this.db.ratings)
      .filter((r) => r.mode === mode && r.matchesPlayed > 0 && this.db.users[r.userId])
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins)
      .slice(0, limit)
      .map((r, i) => ({
        rank: i + 1,
        userId: r.userId,
        username: this.db.users[r.userId].username,
        elo: r.elo,
        level: getLevel(r.elo),
        wins: r.wins,
        losses: r.losses,
      }));
  }

  topToday(mode: GameMode, limit: number): LeaderboardEntryDto[] {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const gained = new Map<string, number>();
    for (let i = this.db.matches.length - 1; i >= 0; i--) {
      const m = this.db.matches[i];
      if (new Date(m.endedAt) < startOfDay) break;
      if (m.kind !== 'ranked' || m.mode !== mode) continue;
      if (m.player1Id) gained.set(m.player1Id, (gained.get(m.player1Id) ?? 0) + m.eloDeltaP1);
      if (m.player2Id) gained.set(m.player2Id, (gained.get(m.player2Id) ?? 0) + m.eloDeltaP2);
    }
    return [...gained]
      .filter(([id]) => this.db.users[id])
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([userId, g], i) => {
        const r = this.getRating(userId, mode);
        return {
          rank: i + 1,
          userId,
          username: this.db.users[userId].username,
          elo: r.elo,
          level: getLevel(r.elo),
          wins: r.wins,
          losses: r.losses,
          gainedToday: g,
        };
      });
  }

  getVocab(userId: string): VocabEntryDto[] {
    return [...(this.db.vocab?.[userId] ?? [])];
  }

  addVocab(userId: string, entry: Omit<VocabEntryDto, 'addedAt'>): VocabEntryDto[] {
    const word = entry.word.trim().toLowerCase();
    if (!word) return this.getVocab(userId);
    this.db.vocab ??= {};
    const list = this.db.vocab[userId] ?? [];
    const existing = list.find((v) => v.word === word);
    if (existing) {
      if (entry.phonetic && !existing.phonetic) existing.phonetic = entry.phonetic;
      if (entry.definition && !existing.definition) existing.definition = entry.definition;
    } else {
      list.unshift({
        word,
        phonetic: entry.phonetic ?? null,
        definition: entry.definition ?? null,
        addedAt: new Date().toISOString(),
      });
    }
    this.db.vocab[userId] = list.slice(0, 500);
    this.scheduleSave();
    return this.getVocab(userId);
  }

  removeVocab(userId: string, rawWord: string): VocabEntryDto[] {
    const word = rawWord.trim().toLowerCase();
    if (!this.db.vocab?.[userId]) return [];
    this.db.vocab[userId] = this.db.vocab[userId].filter((v) => v.word !== word);
    this.scheduleSave();
    return this.getVocab(userId);
  }

  getCachedDefinition(word: string): CachedWordDefinition | null {
    return this.db.definitions?.[word] ?? null;
  }

  saveCachedDefinition(word: string, def: CachedWordDefinition) {
    this.db.definitions ??= {};
    const keys = Object.keys(this.db.definitions);
    if (keys.length >= 5000 && !this.db.definitions[word]) {
      delete this.db.definitions[keys[0]];
    }
    this.db.definitions[word] = def;
    this.scheduleSave();
  }
}
