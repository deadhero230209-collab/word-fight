import type { GameMode } from './modes';

export type Seat = 'p1' | 'p2';
export type MatchKind = 'ranked' | 'bot' | 'private';
export type MatchEndReason = 'score' | 'hp' | 'forfeit' | 'disconnect';

export type RejectReason =
  | 'NOT_IN_DICTIONARY'
  | 'ALREADY_USED'
  | 'WRONG_LENGTH'
  | 'SUFFIX_ABUSE'
  | 'RATE_LIMITED'
  | 'SUSPICIOUS_INPUT'
  | 'ROUND_CLOSED'
  | 'ALREADY_SUBMITTED';

export const REJECT_MESSAGES: Record<RejectReason, string> = {
  NOT_IN_DICTIONARY: 'Нет в словаре',
  ALREADY_USED: 'Слово уже было в матче',
  WRONG_LENGTH: 'Неверная длина',
  SUFFIX_ABUSE: 'Нельзя наращивать окончание (-s/-es/-ed/-ing)',
  RATE_LIMITED: 'Слишком часто',
  SUSPICIOUS_INPUT: 'Подозрительный ввод',
  ROUND_CLOSED: 'Раунд завершён',
  ALREADY_SUBMITTED: 'Вы уже сдали слово',
};

export interface PlayerInfo {
  id: string;
  username: string;
  elo: number;
  level: number;
  isBot: boolean;
  botLevel?: number;
}

export interface MatchSettings {
  roundMs: number;
  suddenDeathMs: number;
  hp: number;
  targetScore: number;
  startLength: number;
  lengthCeiling: number;
  suddenDeathMin: number;
  suddenDeathMax: number;
}

export interface PrivateRoomSettings {
  roundSeconds: number;
  hp: number;
  startLength: number;
  targetScore: number;
}

export interface MatchFoundPayload {
  matchId: string;
  mode: GameMode;
  kind: MatchKind;
  youAre: Seat;
  you: PlayerInfo;
  opponent: PlayerInfo;
  settings: MatchSettings;
  startsInMs: number;
}

export interface RoundStartPayload {
  round: number;
  targetLength: number;
  durationMs: number;
  suddenDeath: boolean;
}

export interface WordAcceptedPayload {
  by: Seat;
  word: string;
  responseMs: number;
  /** true if this submission won the round point */
  scored: boolean;
  scoreP1: number;
  scoreP2: number;
}

export interface RoundResultPayload {
  round: number;
  winner: Seat | null;
  word: string | null;
  words: Partial<Record<Seat, string>>;
  scoreP1: number;
  scoreP2: number;
  hpP1: number;
  hpP2: number;
  hpLost: Seat[];
}

export interface MatchWordEntry {
  round: number;
  by: Seat;
  word: string;
  length: number;
  responseMs: number;
}

export interface EloChange {
  before: number;
  after: number;
  delta: number;
  base: number;
  margin: number;
  multiplier: number;
  calibration: boolean;
}

export interface MatchEndPayload {
  matchId: string;
  mode: GameMode;
  kind: MatchKind;
  youAre: Seat;
  winnerId: string | null;
  winner: Seat;
  reason: MatchEndReason;
  scoreP1: number;
  scoreP2: number;
  hpP1: number;
  hpP2: number;
  maxWordLength: number;
  /** Your Elo delta (ranked only) */
  eloDelta: number | null;
  /** Your new Elo (ranked only) */
  newElo: number | null;
  elo: Partial<Record<Seat, EloChange>> | null;
  words: MatchWordEntry[];
  players: Record<Seat, PlayerInfo>;
}

export type MatchPhase = 'countdown' | 'round' | 'intermission' | 'finished';

export interface MatchStatePayload {
  found: MatchFoundPayload;
  phase: MatchPhase;
  round: RoundStartPayload | null;
  /** ms already elapsed in the current round */
  roundElapsedMs: number;
  scoreP1: number;
  scoreP2: number;
  hpP1: number;
  hpP2: number;
  words: MatchWordEntry[];
  submitted: Record<Seat, boolean>;
  opponentConnected: boolean;
}

export interface QueueStatusPayload {
  inQueue: boolean;
  mode: GameMode | null;
  waitingMs: number;
  window: number;
  playersInQueue: number;
}

export interface Ack<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ServerToClientEvents {
  'queue:status': (p: QueueStatusPayload) => void;
  'match:found': (p: MatchFoundPayload) => void;
  'match:state': (p: MatchStatePayload) => void;
  'round:start': (p: RoundStartPayload) => void;
  'opponent:typing': (p: { length: number }) => void;
  'opponent:connection': (p: { connected: boolean; graceMs: number }) => void;
  'word:rejected': (p: { reason: RejectReason; word: string }) => void;
  'word:accepted': (p: WordAcceptedPayload) => void;
  'round:result': (p: RoundResultPayload) => void;
  'match:end': (p: MatchEndPayload) => void;
  'room:closed': (p: { code: string; reason: string }) => void;
  'error:message': (p: { message: string }) => void;
}

export interface ClientToServerEvents {
  'queue:join': (p: { mode: GameMode }) => void;
  'queue:leave': (p: Record<string, never>) => void;
  'bot:start': (p: { mode: GameMode; botLevel: number }) => void;
  'room:create': (
    p: { mode: GameMode; settings: PrivateRoomSettings },
    ack: (r: Ack<{ code: string }>) => void,
  ) => void;
  'room:join': (p: { code: string }, ack: (r: Ack) => void) => void;
  'room:leave': (p: Record<string, never>) => void;
  'match:typing': (p: { matchId: string; length: number }) => void;
  'match:submit_word': (p: { matchId: string; word: string; timings: number[] }) => void;
  'match:leave': (p: { matchId: string }) => void;
  'match:resync': (p: Record<string, never>) => void;
}

export type ServerEventName = keyof ServerToClientEvents;
export type ServerEventPayload<E extends ServerEventName> = Parameters<ServerToClientEvents[E]>[0];
