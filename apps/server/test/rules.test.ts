import { describe, expect, it } from 'vitest';
import { baseForms, isSuffixAbuse, matchesConstraint, pickRoundConstraint, validateWord } from '../src/game/rules';
import { checkTimings, RateLimiter } from '../src/game/anticheat';
import { createDictionaries } from '../src/dictionary/Dictionary';

const words = new Set([
  'a', 'i', 'at', 'go', 'be', 'bed', 'she', 'shed', 'play', 'plays', 'played', 'playing', 'make', 'making',
  'made', 'stop', 'stopped', 'stops', 'try', 'tried', 'tries', 'box', 'boxes', 'bake', 'baked', 'planet',
  'planets', 'sing', 'singer', 'news', 'new', 'even', 'evening', 'bus', 'buses', 'string', 'run', 'running',
]);
const has = (w: string) => words.has(w);

describe('baseForms', () => {
  it('handles -s/-es/-ed/-ing and spelling changes', () => {
    expect(baseForms('plays', has)).toEqual(new Set(['play']));
    expect(baseForms('played', has)).toEqual(new Set(['play']));
    expect(baseForms('making', has)).toEqual(new Set(['make']));
    expect(baseForms('stopped', has)).toEqual(new Set(['stop']));
    expect(baseForms('running', has)).toEqual(new Set(['run']));
    expect(baseForms('tried', has)).toEqual(new Set(['try']));
    expect(baseForms('tries', has)).toEqual(new Set(['try']));
    expect(baseForms('boxes', has)).toEqual(new Set(['box']));
    expect(baseForms('baked', has)).toEqual(new Set(['bake']));
  });
  it('ignores too-short bases and known exceptions', () => {
    expect(baseForms('bed', has).size).toBe(0);
    expect(baseForms('shed', has).size).toBe(0);
    expect(baseForms('evening', has).size).toBe(0);
    expect(baseForms('string', has).size).toBe(0);
  });
});

describe('isSuffixAbuse', () => {
  it('blocks play → plays → played chains', () => {
    expect(isSuffixAbuse('plays', ['play'], has)).toBe(true);
    expect(isSuffixAbuse('played', ['play', 'plays'], has)).toBe(true);
    expect(isSuffixAbuse('played', ['plays'], has)).toBe(true);
    expect(isSuffixAbuse('playing', ['played'], has)).toBe(true);
  });
  it('allows unrelated words and opponent words', () => {
    expect(isSuffixAbuse('planets', ['play'], has)).toBe(false);
    expect(isSuffixAbuse('singer', ['sing'], has)).toBe(false);
    expect(isSuffixAbuse('plays', [], has)).toBe(false);
  });
});

describe('validateWord', () => {
  const ctx = (over: Partial<Parameters<typeof validateWord>[1]> = {}) => ({
    targetLength: 4,
    has,
    used: new Set<string>(),
    ownWords: [] as string[],
    ...over,
  });
  it('accepts a valid word (case-insensitive, trimmed)', () => {
    expect(validateWord('  PLAY ', ctx())).toBeNull();
  });
  it('rejects wrong length', () => {
    expect(validateWord('plays', ctx())).toBe('WRONG_LENGTH');
  });
  it('rejects unknown words', () => {
    expect(validateWord('zzzz', ctx())).toBe('NOT_IN_DICTIONARY');
    expect(validateWord('pl4y', ctx())).toBe('NOT_IN_DICTIONARY');
  });
  it('rejects already used words', () => {
    expect(validateWord('play', ctx({ used: new Set(['play']) }))).toBe('ALREADY_USED');
  });
  it('rejects suffix abuse', () => {
    expect(validateWord('plays', ctx({ targetLength: 5, ownWords: ['play'] }))).toBe('SUFFIX_ABUSE');
  });
  it('round 1 accepts a and i', () => {
    expect(validateWord('a', ctx({ targetLength: 1 }))).toBeNull();
    expect(validateWord('I', ctx({ targetLength: 1 }))).toBeNull();
  });
  it('enforces round constraints (starts_with, contains, forbid)', () => {
    expect(matchesConstraint('planet', { kind: 'starts_with', letter: 'p' })).toBe(true);
    expect(matchesConstraint('planet', { kind: 'starts_with', letter: 'm' })).toBe(false);
    expect(matchesConstraint('planet', { kind: 'contains', letter: 'n' })).toBe(true);
    expect(matchesConstraint('planet', { kind: 'forbid', letter: 'e' })).toBe(false);
    expect(matchesConstraint('play', { kind: 'forbid', letter: 'e' })).toBe(true);
    expect(
      validateWord('play', ctx({ constraint: { kind: 'starts_with', letter: 'm' } })),
    ).toBe('CONSTRAINT_FAILED');
    expect(
      validateWord('play', ctx({ constraint: { kind: 'starts_with', letter: 'p' } })),
    ).toBeNull();
  });
  it('pickRoundConstraint verifies enough valid words exist', () => {
    const many = [
      'cat', 'car', 'cap', 'can', 'cab', 'cow', 'cup', 'cut', 'cog', 'cod', 'cot', 'cub',
      'dog', 'dot', 'den', 'dim', 'dip', 'dug', 'man', 'map', 'mat', 'men', 'met', 'mix',
    ];
    const d = createDictionaries(many, many);
    let seed = 7;
    const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const c = pickRoundConstraint(3, d.common, new Set(), null, rng);
    expect(c).not.toBeNull();
    expect(pickRoundConstraint(2, d.common, new Set())).toBeNull();
  });
});

describe('anticheat', () => {
  it('accepts human-like timings', () => {
    expect(checkTimings('planet', [120, 95, 110, 88, 102], 950).ok).toBe(true);
  });
  it('rejects pasted words (too few keystrokes)', () => {
    expect(checkTimings('planet', []).ok).toBe(false);
    expect(checkTimings('planet', undefined).ok).toBe(false);
  });
  it('rejects inhuman speed and total response time', () => {
    expect(checkTimings('planet', [5, 6, 5, 7, 5]).ok).toBe(false);
    expect(checkTimings('management', [90, 110, 80, 120, 95, 105, 88, 115, 92], 150).ok).toBe(false);
  });
  it('rejects perfectly even intervals', () => {
    expect(checkTimings('planets', [100, 100, 101, 100, 100, 100]).ok).toBe(false);
  });
  it('skips very short words', () => {
    expect(checkTimings('at', []).ok).toBe(true);
  });
  it('rate limits to 5 per second', () => {
    const rl = new RateLimiter(5, 1000);
    for (let i = 0; i < 5; i++) expect(rl.hit(1000 + i)).toBe(true);
    expect(rl.hit(1010)).toBe(false);
    expect(rl.hit(2001)).toBe(true);
  });
});
