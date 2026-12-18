import type { RejectReason, RoundConstraint } from '@wordfight/shared';

export interface ValidationContext {
  targetLength: number;
  has: (word: string) => boolean;
  /** words already used by anyone in the match */
  used: ReadonlySet<string>;
  /** words previously played by this player */
  ownWords: readonly string[];
  /** optional round constraint (starts_with / contains / forbid) */
  constraint?: RoundConstraint | null;
}

const MIN_BASE_LEN = 3;

/** Genuine words that look like an inflection of a short word */
const SUFFIX_EXCEPTIONS = new Set([
  'shed', 'bred', 'sped', 'fled', 'hers', 'ours', 'yours', 'news', 'during', 'evening',
  'morning', 'ceiling', 'pudding', 'wedding',
]);

export function normalizeWord(raw: string): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function matchesConstraint(word: string, constraint: RoundConstraint | null | undefined): boolean {
  if (!constraint) return true;
  const ch = constraint.letter.toLowerCase();
  switch (constraint.kind) {
    case 'starts_with':
      return word.startsWith(ch);
    case 'contains':
      return word.includes(ch);
    case 'forbid':
      return !word.includes(ch);
  }
}

const START_LETTERS = 'abcdefghlmnoprstw';
const CONTAIN_LETTERS = 'acdegilmnoprstu';
const FORBID_LETTERS = 'eastrion';

export interface ConstraintDict {
  hasAtLeast(length: number, minCount: number, accept: (w: string) => boolean): boolean;
}

/**
 * Picks a fair random constraint for a round so players cannot rely on a memorized
 * fixed word list across matches. Always verifies that enough unused dictionary words
 * satisfy the constraint.
 */
export function pickRoundConstraint(
  length: number,
  dict: ConstraintDict,
  used: ReadonlySet<string>,
  prev: RoundConstraint | null = null,
  random: () => number = Math.random,
): RoundConstraint | null {
  if (length < 3) return null;
  const minChoices = length >= 14 ? 4 : 12;

  for (let attempt = 0; attempt < 36; attempt++) {
    const roll = random();
    let kind: RoundConstraint['kind'];
    let pool: string;
    if (roll < 0.45) {
      kind = 'starts_with';
      pool = START_LETTERS;
    } else if (roll < 0.8) {
      kind = 'contains';
      pool = CONTAIN_LETTERS;
    } else {
      kind = 'forbid';
      pool = FORBID_LETTERS;
    }
    const letter = pool[Math.floor(random() * pool.length)];
    if (prev && prev.kind === kind && prev.letter === letter) continue;

    const candidate: RoundConstraint = { kind, letter };
    const ok = dict.hasAtLeast(length, minChoices, (w) => !used.has(w) && matchesConstraint(w, candidate));
    if (ok) return candidate;
  }
  return null;
}

/**
 * Candidate base forms (dictionary words) a word could have been built from
 * by adding -s / -es / -ed / -ing, accounting for common spelling changes:
 * e-drop (make → making), consonant doubling (stop → stopped), y → i (try → tried).
 */
export function baseForms(word: string, has: (w: string) => boolean): Set<string> {
  const out = new Set<string>();
  if (SUFFIX_EXCEPTIONS.has(word)) return out;
  const add = (b: string) => {
    if (b.length >= MIN_BASE_LEN && b !== word && has(b)) out.add(b);
  };
  const doubled = (s: string) => s.length >= 2 && s[s.length - 1] === s[s.length - 2];

  if (word.endsWith('ing')) {
    const stem = word.slice(0, -3);
    add(stem);
    add(stem + 'e');
    if (doubled(stem)) add(stem.slice(0, -1));
    if (stem.endsWith('y')) add(stem.slice(0, -1) + 'ie'); // lying → lie
  }
  if (word.endsWith('ed')) {
    const stem = word.slice(0, -2);
    add(stem);
    add(word.slice(0, -1)); // baked → bake
    if (doubled(stem)) add(stem.slice(0, -1));
    if (word.endsWith('ied')) add(word.slice(0, -3) + 'y');
  }
  if (word.endsWith('es')) {
    add(word.slice(0, -2));
    if (word.endsWith('ies')) add(word.slice(0, -3) + 'y');
  }
  if (word.endsWith('s') && !word.endsWith('ss')) {
    add(word.slice(0, -1));
  }
  return out;
}

/**
 * Suffix abuse: the new word is an inflection (-s/-es/-ed/-ing) of one of the player's
 * own previous words or of the same base (play → plays → played).
 */
export function isSuffixAbuse(
  word: string,
  ownWords: readonly string[],
  has: (w: string) => boolean,
): boolean {
  if (ownWords.length === 0) return false;
  const bases = baseForms(word, has);
  if (bases.size === 0) return false;
  for (const prev of ownWords) {
    if (bases.has(prev)) return true;
    for (const b of baseForms(prev, has)) if (bases.has(b)) return true;
  }
  return false;
}

export function validateWord(rawWord: string, ctx: ValidationContext): RejectReason | null {
  const word = normalizeWord(rawWord);
  if (word.length !== ctx.targetLength) return 'WRONG_LENGTH';
  if (!/^[a-z]+$/.test(word) || !ctx.has(word)) return 'NOT_IN_DICTIONARY';
  if (!matchesConstraint(word, ctx.constraint)) return 'CONSTRAINT_FAILED';
  if (ctx.used.has(word)) return 'ALREADY_USED';
  if (isSuffixAbuse(word, ctx.ownWords, ctx.has)) return 'SUFFIX_ABUSE';
  return null;
}
