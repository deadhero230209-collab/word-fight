export type GameMode = 'common' | 'all_include';

export const MODES: GameMode[] = ['common', 'all_include'];

export interface ModeConfig {
  id: GameMode;
  label: string;
  subtitle: string;
  description: string;
  /** Length after which Sudden Death starts */
  lengthCeiling: number;
}

export const MODE_CONFIG: Record<GameMode, ModeConfig> = {
  common: {
    id: 'common',
    label: 'Common',
    subtitle: 'Standard',
    description: 'Топ-20 000 частых английских слов. Потолок 16 букв.',
    lengthCeiling: 16,
  },
  all_include: {
    id: 'all_include',
    label: 'All-Include',
    subtitle: 'Hardcore',
    description: 'Полный словарь (~290 000 слов). Потолок 24 буквы.',
    lengthCeiling: 24,
  },
};

export const MATCH_DEFAULTS = {
  roundMs: 15_000,
  suddenDeathMs: 8_000,
  hp: 3,
  targetScore: 10,
  startLength: 1,
  suddenDeathMin: 8,
  suddenDeathMax: 15,
  /** Delay between match:found and the first round */
  countdownMs: 3_000,
  /** Pause between rounds */
  intermissionMs: 1_800,
  /** Reconnect grace period */
  reconnectGraceMs: 15_000,
} as const;

export const PRIVATE_LIMITS = {
  roundSeconds: { min: 5, max: 60, default: 15 },
  hp: { min: 1, max: 10, default: 3 },
  startLength: { min: 1, max: 10, default: 1 },
  targetScore: { min: 3, max: 30, default: 10 },
} as const;

export function isGameMode(v: unknown): v is GameMode {
  return v === 'common' || v === 'all_include';
}
