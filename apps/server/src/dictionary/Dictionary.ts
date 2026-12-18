import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import type { GameMode } from '@wordfight/shared';

const UNRANKED = Number.MAX_SAFE_INTEGER;

interface LengthBucket {
  /** words sorted by frequency rank (unranked words at the end, random order) */
  words: string[];
  ranks: number[];
}

/**
 * In-memory dictionary. Validation is O(1) via Set, bot sampling uses per-length buckets
 * sorted by frequency rank so a "top-N words" slice is a prefix of the bucket.
 */
export class Dictionary {
  private readonly set: Set<string>;
  private readonly buckets = new Map<number, LengthBucket>();

  constructor(
    readonly mode: GameMode,
    words: Iterable<string>,
    private readonly rankMap: Map<string, number>,
  ) {
    this.set = new Set(words);
    const tmp = new Map<number, { w: string; r: number }[]>();
    for (const w of this.set) {
      const r = rankMap.get(w) ?? UNRANKED;
      let arr = tmp.get(w.length);
      if (!arr) tmp.set(w.length, (arr = []));
      arr.push({ w, r });
    }
    for (const [len, arr] of tmp) {
      arr.sort((a, b) => a.r - b.r || (a.w < b.w ? -1 : 1));
      this.buckets.set(len, { words: arr.map((x) => x.w), ranks: arr.map((x) => x.r) });
    }
  }

  get size(): number {
    return this.set.size;
  }

  has(word: string): boolean {
    return this.set.has(word);
  }

  rankOf(word: string): number | null {
    const r = this.rankMap.get(word);
    return r === undefined ? null : r;
  }

  countOfLength(length: number): number {
    return this.buckets.get(length)?.words.length ?? 0;
  }

  /** Fast check whether at least `minCount` words of `length` match `accept`. */
  hasAtLeast(length: number, minCount: number, accept: (w: string) => boolean): boolean {
    const b = this.buckets.get(length);
    if (!b || b.words.length < minCount) return false;
    let count = 0;
    for (let i = 0; i < b.words.length; i++) {
      if (accept(b.words[i])) {
        count++;
        if (count >= minCount) return true;
      }
    }
    return false;
  }

  lengthHistogram(): Record<number, number> {
    const out: Record<number, number> = {};
    for (const [len, b] of [...this.buckets].sort((a, b) => a[0] - b[0])) out[len] = b.words.length;
    return out;
  }

  /** number of words of given length whose frequency rank < maxRank */
  private poolSize(length: number, maxRank: number): number {
    const b = this.buckets.get(length);
    if (!b) return 0;
    if (maxRank >= UNRANKED) return b.words.length;
    let lo = 0;
    let hi = b.ranks.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (b.ranks[mid] < maxRank) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /**
   * Picks a random word of given length among words with rank < maxRank
   * (Infinity = whole dictionary) that satisfies `accept`.
   */
  randomWord(
    length: number,
    maxRank: number,
    accept: (w: string) => boolean,
    random: () => number = Math.random,
  ): string | null {
    const b = this.buckets.get(length);
    if (!b) return null;
    const n = this.poolSize(length, Number.isFinite(maxRank) ? maxRank : UNRANKED);
    if (n === 0) return null;
    for (let i = 0; i < 40; i++) {
      const w = b.words[Math.floor(random() * n)];
      if (accept(w)) return w;
    }
    // fallback: linear scan from random offset
    const start = Math.floor(random() * n);
    for (let i = 0; i < n; i++) {
      const w = b.words[(start + i) % n];
      if (accept(w)) return w;
    }
    return null;
  }
}

export interface Dictionaries {
  common: Dictionary;
  all_include: Dictionary;
}

function readList(file: string): string[] {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim().toLowerCase())
    .filter((l) => /^[a-z]+$/.test(l));
}

export function loadDictionaries(dataDir: string): Dictionaries {
  const commonFile = path.join(dataDir, 'common.txt');
  const allFile = path.join(dataDir, 'all_include.txt');
  if (!existsSync(commonFile) || !existsSync(allFile)) {
    throw new Error(
      `Dictionaries not found in ${dataDir}. Run "npm run dict" to download and build them.`,
    );
  }
  const commonWords = readList(commonFile);
  const rank = new Map<string, number>();
  commonWords.forEach((w, i) => {
    if (!rank.has(w)) rank.set(w, i);
  });
  const allWords = readList(allFile);
  return createDictionaries(commonWords, allWords, rank);
}

export function createDictionaries(
  commonWords: string[],
  allWords: string[],
  rank?: Map<string, number>,
): Dictionaries {
  const r = rank ?? new Map(commonWords.map((w, i) => [w, i] as const));
  const all = new Set(allWords);
  for (const w of commonWords) all.add(w);
  return {
    common: new Dictionary('common', commonWords, r),
    all_include: new Dictionary('all_include', all, r),
  };
}
