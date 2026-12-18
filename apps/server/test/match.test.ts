import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerInfo, ServerEventName } from '@wordfight/shared';
import { createDictionaries } from '../src/dictionary/Dictionary';
import { Match, type MatchResolution, type MatchSummary, type SeatHandle } from '../src/game/Match';
import { defaultSettings } from '../src/game/MatchManager';

const WORDS = [
  'a', 'i', 'at', 'an', 'is', 'go', 'cat', 'dog', 'sun', 'run', 'play', 'tree', 'word', 'fish', 'plays',
  'apple', 'house', 'planet', 'garden', 'machine', 'kitchen', 'elephant', 'mountain',
];
const dicts = createDictionaries(WORDS, WORDS);

interface Recorded { event: ServerEventName; payload: any }

function fakeSeat(id: string): SeatHandle & { log: Recorded[]; last: (e: ServerEventName) => any } {
  const info: PlayerInfo = { id, username: id, elo: 1000, level: 3, isBot: false };
  const log: Recorded[] = [];
  return {
    info,
    userId: id,
    log,
    send: (event, payload) => log.push({ event, payload }),
    last: (e) => [...log].reverse().find((r) => r.event === e)?.payload,
  };
}

const human = (w: string) => Array.from({ length: Math.max(0, w.length - 1) }, (_, i) => 90 + ((i * 37) % 60));

describe('Match engine', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(over: Partial<ReturnType<typeof defaultSettings>> = {}) {
    const p1 = fakeSeat('u1');
    const p2 = fakeSeat('u2');
    const resolve = vi.fn<(s: MatchSummary) => MatchResolution>(() => ({ elo: null }));
    const match = new Match({
      id: 'm1',
      mode: 'common',
      kind: 'private',
      dict: dicts.common,
      settings: { ...defaultSettings('common'), startLength: 1, ...over },
      seats: [p1, p2],
      resolve,
      countdownMs: 1000,
      intermissionMs: 500,
      latencyGraceMs: 0,
      enableConstraints: false,
      random: () => 0,
    });
    match.start();
    return { match, p1, p2, resolve };
  }

  it('sends match:found and starts at length 1 after countdown', () => {
    const { p1, p2 } = setup();
    expect(p1.last('match:found').youAre).toBe('p1');
    expect(p2.last('match:found').opponent.id).toBe('u1');
    vi.advanceTimersByTime(1000);
    expect(p1.last('round:start')).toMatchObject({ round: 1, targetLength: 1, durationMs: 15000, suddenDeath: false });
  });

  it('first valid word scores, second avoids HP loss, length grows', () => {
    const { match, p1, p2 } = setup();
    vi.advanceTimersByTime(1000);
    match.submit(1, 'I', []);
    match.submit(0, 'i', []); // already used by opponent
    expect(p1.last('word:rejected').reason).toBe('ALREADY_USED');
    match.submit(0, 'a', []);
    const res = p1.last('round:result');
    expect(res).toMatchObject({ winner: 'p2', scoreP1: 0, scoreP2: 1, hpP1: 3, hpP2: 3, hpLost: [] });
    vi.advanceTimersByTime(500);
    expect(p2.last('round:start').targetLength).toBe(2);
  });

  it('player who fails to answer before the timer loses 1 HP', () => {
    const { match, p1 } = setup();
    vi.advanceTimersByTime(1000);
    match.submit(0, 'a', []);
    vi.advanceTimersByTime(15000);
    expect(p1.last('round:result')).toMatchObject({ winner: 'p1', hpP1: 3, hpP2: 2, hpLost: ['p2'] });
  });

  it('rejects wrong length / unknown / suffix abuse / double submit', () => {
    const { match, p1 } = setup({ startLength: 4 });
    vi.advanceTimersByTime(1000);
    match.submit(0, 'cat', human('cat'));
    expect(p1.last('word:rejected').reason).toBe('WRONG_LENGTH');
    match.submit(0, 'zzzz', human('zzzz'));
    expect(p1.last('word:rejected').reason).toBe('NOT_IN_DICTIONARY');
    match.submit(0, 'play', human('play'));
    match.submit(0, 'tree', human('tree'));
    expect(p1.last('word:rejected').reason).toBe('ALREADY_SUBMITTED');
    vi.advanceTimersByTime(15000 + 500);
    match.submit(0, 'plays', human('plays'));
    expect(p1.last('word:rejected').reason).toBe('SUFFIX_ABUSE');
  });

  it('rejects pasted input (no keystroke timings)', () => {
    const { match, p1 } = setup({ startLength: 6 });
    vi.advanceTimersByTime(1000);
    vi.advanceTimersByTime(1200);
    match.submit(0, 'planet', []);
    expect(p1.last('word:rejected').reason).toBe('SUSPICIOUS_INPUT');
    match.submit(0, 'planet', human('planet'));
    expect(p1.last('word:accepted').word).toBe('planet');
  });

  it('ends by HP when a player loses all lives', () => {
    const { match, p1, resolve } = setup({ hp: 2 });
    vi.advanceTimersByTime(1000);
    match.submit(0, 'a', []);
    vi.advanceTimersByTime(15000 + 500);
    match.submit(0, 'at', []);
    vi.advanceTimersByTime(15000);
    const end = p1.last('match:end');
    expect(end).toMatchObject({ winner: 'p1', reason: 'hp', scoreP1: 2, hpP2: 0 });
    expect(resolve).toHaveBeenCalledOnce();
    expect(resolve.mock.calls[0][0].marginRatio).toBe(1);
  });

  it('ends by score when target reached', () => {
    const { match, p2 } = setup({ targetScore: 2 });
    vi.advanceTimersByTime(1000);
    match.submit(1, 'a', []);
    match.submit(0, 'i', []);
    vi.advanceTimersByTime(500);
    match.submit(1, 'go', []);
    const end = p2.last('match:end');
    expect(end).toMatchObject({ winner: 'p2', reason: 'score', scoreP2: 2, scoreP1: 0 });
    expect(end.words.map((w: any) => w.word)).toEqual(['a', 'i', 'go']);
  });

  it('switches to Sudden Death after the ceiling', () => {
    const { match, p1 } = setup({ startLength: 16, lengthCeiling: 16, hp: 10 });
    vi.advanceTimersByTime(1000);
    expect(p1.last('round:start')).toMatchObject({ targetLength: 16, suddenDeath: false });
    vi.advanceTimersByTime(15000 + 500);
    expect(p1.last('round:start')).toMatchObject({ targetLength: 8, suddenDeath: true, durationMs: 8000 });
    expect(match.round).toBe(2);
  });

  it('forfeit gives the win to the opponent with max margin', () => {
    const { match, p2, resolve } = setup();
    vi.advanceTimersByTime(1000);
    match.forfeit(0, 'disconnect');
    expect(p2.last('match:end')).toMatchObject({ winner: 'p2', reason: 'disconnect' });
    expect(resolve.mock.calls[0][0].marginRatio).toBe(1);
  });

  it('relays typing to the opponent only', () => {
    const { match, p1, p2 } = setup();
    vi.advanceTimersByTime(1000);
    match.typing(0, 1);
    expect(p2.last('opponent:typing')).toEqual({ length: 1 });
    expect(p1.last('opponent:typing')).toBeUndefined();
  });
});
