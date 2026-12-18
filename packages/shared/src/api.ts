import type { GameMode } from './modes';
import type {
  LobbyStatsPayload,
  MatchEndReason,
  MatchKind,
  MatchWordEntry,
  PrivateRoomSettings,
  Seat,
} from './protocol';

/** REST DTOs shared between server and web */

export interface UserDto {
  id: string;
  username: string;
  createdAt: string;
  hasPassword?: boolean;
}

export interface RatingDto {
  mode: GameMode;
  elo: number;
  level: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  currentStreak: number;
  bestElo: number;
  calibrationLeft: number;
}

export interface MeDto {
  user: UserDto;
  /** Short recovery code (WF-XXXX-XXXX) so the player can sign back in on any device */
  recoveryCode: string;
  ratings: Record<GameMode, RatingDto>;
  /** Active private room hosted by this user, if any */
  hostedRoom: RoomInfoDto | null;
}

export interface AuthResponse extends MeDto {
  token: string;
}

export interface MatchSummaryDto {
  id: string;
  mode: GameMode;
  kind: MatchKind;
  botLevel: number | null;
  reason: MatchEndReason;
  startedAt: string;
  endedAt: string;
  maxWordLength: number;
  players: Record<Seat, { id: string | null; username: string }>;
  winnerSeat: Seat;
  scoreP1: number;
  scoreP2: number;
  hpP1: number;
  hpP2: number;
  eloDeltaP1: number;
  eloDeltaP2: number;
  words?: MatchWordEntry[];
}

export interface LeaderboardEntryDto {
  rank: number;
  userId: string;
  username: string;
  elo: number;
  level: number;
  wins: number;
  losses: number;
  /** only for top-today */
  gainedToday?: number;
}

export interface ProfileDto {
  user: UserDto;
  mode: GameMode;
  rating: RatingDto;
  stats: {
    winrate: number;
    rankedMatches: number;
    practiceMatches: number;
    longestWord: string | null;
    avgResponseMs: number | null;
    wordsTyped: number;
  };
  eloHistory: { at: string; elo: number }[];
  recentMatches: MatchSummaryDto[];
}

export interface RoomInfoDto {
  code: string;
  mode: GameMode;
  host: string;
  hostId: string;
  expiresAt: string;
  settings: PrivateRoomSettings;
}

export interface WordMeaningDto {
  partOfSpeech: string;
  definitions: { definition: string; example?: string }[];
}

export interface WordDefinitionDto {
  word: string;
  phonetic: string | null;
  audioUrl: string | null;
  translationRu: string | null;
  synonymsRu: string[];
  inCommon: boolean;
  inAllInclude: boolean;
  frequencyRank: number | null;
  meanings: WordMeaningDto[];
}

export interface VocabEntryDto {
  word: string;
  phonetic: string | null;
  definition: string | null;
  addedAt: string;
}

export type StatsDto = LobbyStatsPayload;
