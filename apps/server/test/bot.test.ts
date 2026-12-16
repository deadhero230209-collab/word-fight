import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDictionaries, loadDictionaries, type Dictionaries } from '../src/dictionary/Dictionary';
import { BotController, botProfile, planAnswer } from '../src/game/bot';
import { Match } from '../src/game/Match';
import { defaultSettings } from '../src/game/MatchManager';
import { Matchmaker, searchWindow } from '../src/game/Matchmaker';

const dataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data');
const hasRealDict = existsSync(path.join(dataDir, 'common.txt'));

describe('bot profiles', () => {
  it('follows the spec tiers', () => {
    expect(botProfile(1)).toMatchObject({ maxRank: 3000, longWordFailChance: 0.45 });
    expect(botProfile(4)).toMatchObject({ maxRank: 8000, longWordFailChance: 0.3 });
    expect(botProfile(6).maxRank).toBe(15000);
    expect(botProfile(10).maxRank).toBe(Infinity);
    expect(botProfile(10).longWordFailChance).toBe(0.03);
  });
  it('even level is stronger than odd level in the same tier', () => {
    const l3 = botProfile(3);
    const l4 = botProfile(4);
    expect(l4.wpm[0]).toBeGreaterThanOrEqual(l3.wpm[1]);
    expect(l4.thinkMs[1]).toBeLessThanOrEqual(l3.thinkMs[0]);
  });
  it('computes totalMs with the spec formula', () => {
    // random() = 0 → lowest think in tier-lower-half ([1800,2400] for L5), lowest wpm ([65,72.5]), jitter -250
    const p = botProfile(5);
    const plan = planAnswer(p, 6, () => 'planet', () => 0);
    const think = p.thinkMs[0] * (1 + 6 * 0.12);
    const charMs = 1000 / ((p.wpm[0] * 5) / 60);
    expect(plan.totalMs).toBeCloseTo(think + 6 * charMs - 250, 5);
    expect(plan.willFail).toBe(false);
  });
  it('fails long words with configured probability', () => {
    const plan = planAnswer(botProfile(1), 12, () => 'considerable', () => 0.1);
    expect(plan.willFail).toBe(true);
  });
});

describe('Dictionary sampling', () => {
  const d = createDictionaries(['the', 'cat', 'dog', 'zebra', 'apple'], ['the', 'cat', 'dog', 'zebra', 'apple', 'qat', 'xylyl']);
  it('respects rank limits', () => {
    for (let i = 0; i < 20; i++) expect(['the']).toContain(d.common.randomWord(3, 1, () => true));
    expect(d.all_include.randomWord(3, Infinity, (w) => w === 'qat')).toBe('qat');
    expect(d.common.randomWord(9, Infinity, () => true)).toBeNull();
  });
});

describe('Matchmaker', () => {
  it('window grows +50 every 5s', () => {
    expect(searchWindow(0)).toBe(100);
    expect(searchWindow(4999)).toBe(100);
    expect(searchWindow(5000)).toBe(150);
    expect(searchWindow(12000)).toBe(200);
  });
  it('pairs only within the window, per mode', () => {
    const mm = new Matchmaker();
    mm.join('a', 'common', 1000, 0);
    mm.join('b', 'common', 1180, 0);
    mm.join('c', 'all_include', 1000, 0);
    expect(mm.tick(1000)).toHaveLength(0);
    const pairs = mm.tick(10_000); // window 200
    expect(pairs).toHaveLength(1);
    expect(pairs[0].map((e) => e.userId).sort()).toEqual(['a', 'b']);
    expect(mm.size('common')).toBe(0);
    expect(mm.size('all_include')).toBe(1);
  });
  it('prefers the closest opponent', () => {
    const mm = new Matchmaker();
    mm.join('a', 'common', 1000, 0);
    mm.join('b', 'common', 1090, 0);
    mm.join('c', 'common', 1020, 0);
    const [pair] = mm.tick(100);
    expect(pair.map((e) => e.userId).sort()).toEqual(['a', 'c']);
  });
});

describe.skipIf(!hasRealDict)('bot vs bot on real dictionaries', () => {
  let dicts: Dictionaries;
  beforeEach(() => {
    vi.useFakeTimers();
    dicts ??= loadDictionaries(dataDir);
  });
  afterEach(() => vi.useRealTimers());

  function duel(levelA: number, levelB: number, mode: 'common' | 'all_include', seed: number) {
    let s = seed;
    const random = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const a = new BotController(levelA, mode, random);
    const b = new BotController(levelB, mode, random);
    let result: { winner: number; score: number[]; maxLen: number } | null = null;
    const match = new Match({
      id: `sim-${seed}`,
      mode,
      kind: 'bot',
      dict: dicts[mode],
      settings: defaultSettings(mode),
      seats: [a.seatHandle(), b.seatHandle()],
      resolve: (sum) => {
        result = { winner: sum.winner, score: sum.score, maxLen: sum.maxWordLength };
        return { elo: null };
      },
      random,
    });
    a.attach(match, 0);
    b.attach(match, 1);
    match.start();
    for (let i = 0; i < 400 && !result; i++) vi.advanceTimersByTime(1000);
    return result!;
  }

  it('matches always finish and the stronger bot wins most of the time', () => {
    let strongWins = 0;
    const N = 20;
    for (let i = 0; i < N; i++) {
      const r = duel(9, 2, 'common', i + 1);
      expect(r).not.toBeNull();
      if (r.winner === 0) strongWins++;
    }
    expect(strongWins).toBeGreaterThanOrEqual(N * 0.8);
  });

  it('all-include duel finishes', () => {
    const r = duel(10, 10, 'all_include', 42);
    expect(r).not.toBeNull();
    expect(Math.max(...r.score)).toBeGreaterThan(0);
  });
});
