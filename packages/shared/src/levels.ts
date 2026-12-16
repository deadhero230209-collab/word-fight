export interface LevelInfo {
  level: number;
  min: number;
  /** Inclusive upper bound, Infinity for level 10 */
  max: number;
  title: string;
  color: string;
}

export const LEVELS: LevelInfo[] = [
  { level: 1, min: 100, max: 800, title: 'Новичок', color: '#e5e7eb' },
  { level: 2, min: 801, max: 950, title: 'Базовый', color: '#1ce400' },
  { level: 3, min: 951, max: 1100, title: 'Стартовый', color: '#1ce400' },
  { level: 4, min: 1101, max: 1250, title: 'Уверенный', color: '#ffc800' },
  { level: 5, min: 1251, max: 1400, title: 'Средний+', color: '#ffc800' },
  { level: 6, min: 1401, max: 1550, title: 'Продвинутый', color: '#ffc800' },
  { level: 7, min: 1551, max: 1700, title: 'Сильный', color: '#ffc800' },
  { level: 8, min: 1701, max: 1850, title: 'Эксперт', color: '#ff6309' },
  { level: 9, min: 1851, max: 2000, title: 'Полупрофи', color: '#ff6309' },
  { level: 10, min: 2001, max: Number.POSITIVE_INFINITY, title: 'Мастер', color: '#fe1f00' },
];

export function getLevel(elo: number): number {
  for (const l of LEVELS) {
    if (elo <= l.max) return l.level;
  }
  return 10;
}

export function getLevelInfo(elo: number): LevelInfo {
  return LEVELS[getLevel(elo) - 1];
}

/** Progress (0..1) inside the current level band. Level 10 uses a virtual 300-wide band. */
export function levelProgress(elo: number): number {
  const info = getLevelInfo(elo);
  const lo = info.level === 1 ? 100 : info.min - 1;
  const hi = Number.isFinite(info.max) ? info.max : info.min + 300;
  return Math.min(1, Math.max(0, (elo - lo) / (hi - lo)));
}

/** Representative Elo for a bot of given level (1..10) */
export function botElo(level: number): number {
  const table = [700, 875, 1025, 1175, 1325, 1475, 1625, 1775, 1925, 2100];
  return table[Math.min(10, Math.max(1, Math.round(level))) - 1];
}
