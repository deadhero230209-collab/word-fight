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
    subtitle: 'Стандарт',
    description: 'Частые английские слова, с 3 до 16 букв, затем Sudden Death.',
    lengthCeiling: 16,
  },
  all_include: {
    id: 'all_include',
    label: 'All-Include',
    subtitle: 'Хардкор',
    description: 'Полный словарь с редкими терминами, до 24 букв.',
    lengthCeiling: 24,
  },
};

export const MATCH_DEFAULTS = {
  roundMs: 15_000,
  suddenDeathMs: 8_000,
  hp: 3,
  targetScore: 10,
  /** Ranked & Bot matches start at 3 letters (no 1-letter ping lottery) */
  startLength: 3,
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
  startLength: { min: 1, max: 10, default: 3 },
  targetScore: { min: 3, max: 30, default: 10 },
} as const;

export function isGameMode(v: unknown): v is GameMode {
  return v === 'common' || v === 'all_include';
}

/** Russian declension for "буква" (nominative: 1 буква, 2 буквы, 5 букв) */
export function pluralLettersNom(n: number): string {
  const abs = Math.abs(Math.floor(n));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${abs} букв`;
  if (mod10 === 1) return `${abs} буква`;
  if (mod10 >= 2 && mod10 <= 4) return `${abs} буквы`;
  return `${abs} букв`;
}

/** Russian declension for "с N букв" (genitive: с 1 буквы, с 2 букв, с 5 букв) */
export function pluralLettersGen(n: number): string {
  const abs = Math.abs(Math.floor(n));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod10 === 1 && mod100 !== 11) return `${abs} буквы`;
  return `${abs} букв`;
}
