/**
 * Builds data/common.txt and data/all_include.txt from open word lists.
 *
 *  - Frequency:   hermitdave/FrequencyWords (OpenSubtitles 2018, top 50k, MIT/CC-BY-SA)
 *  - Validation:  ENABLE (public domain) + SOWPODS / Collins Scrabble Words list
 *  - Long words:  dwyl/english-words words_alpha (Unlicense) — only words of 16+ letters,
 *                 because Scrabble lists stop at 15 letters
 *
 * common.txt      — top COMMON_SIZE dictionary-valid words, in frequency order (line = rank)
 * all_include.txt — full dictionary (alphabetical), superset of common
 *
 * Usage: npm run dict   (from repo root or apps/server)
 */
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const COMMON_SIZE = 20_000;
const COMMON_MAX_LEN = 16;
const ALL_MAX_LEN = 25;
const LONG_WORD_MIN = 16;

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(here, '../data');
const rawDir = path.join(dataDir, 'raw');

const SOURCES = {
  freq: 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt',
  enable: 'https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt',
  sowpods: 'https://raw.githubusercontent.com/jesstess/Scrabble/master/scrabble/sowpods.txt',
  alpha: 'https://raw.githubusercontent.com/dwyl/english-words/master/words_alpha.txt',
} as const;

/** Tokens that the frequency list contains because of contractions / names */
const COMMON_BLOCKLIST = new Set(['ll', 've', 're', 'didn', 'doesn', 'isn', 'wasn', 'couldn', 'wouldn', 'shouldn', 'aren', 'weren', 'hasn', 'haven', 'hadn', 'mustn', 'needn']);

const WORD_RE = /^[a-z]+$/;

async function exists(p: string) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function download(name: keyof typeof SOURCES): Promise<string> {
  const file = path.join(rawDir, `${name}.txt`);
  if (await exists(file)) {
    console.log(`  cached  ${name}`);
    return readFile(file, 'utf8');
  }
  console.log(`  fetch   ${SOURCES[name]}`);
  const res = await fetch(SOURCES[name]);
  if (!res.ok) throw new Error(`Failed to download ${name}: HTTP ${res.status}`);
  const text = await res.text();
  await writeFile(file, text, 'utf8');
  return text;
}

function lines(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter(Boolean);
}

async function main() {
  await mkdir(rawDir, { recursive: true });
  console.log('Downloading word lists...');
  const [freqRaw, enableRaw, sowpodsRaw, alphaRaw] = await Promise.all([
    download('freq'),
    download('enable'),
    download('sowpods'),
    download('alpha'),
  ]);

  const valid = new Set<string>();
  for (const w of lines(enableRaw)) if (WORD_RE.test(w)) valid.add(w);
  for (const w of lines(sowpodsRaw)) if (WORD_RE.test(w)) valid.add(w);
  valid.add('a');
  valid.add('i');

  // --- Common: frequency order, dictionary-validated
  const common: string[] = [];
  const seen = new Set<string>();
  for (const line of lines(freqRaw)) {
    const word = line.split(/\s+/)[0];
    if (!WORD_RE.test(word) || seen.has(word)) continue;
    if (word.length === 1 && word !== 'a' && word !== 'i') continue;
    if (word.length > COMMON_MAX_LEN) continue;
    if (COMMON_BLOCKLIST.has(word)) continue;
    if (!valid.has(word)) continue;
    seen.add(word);
    common.push(word);
    if (common.length >= COMMON_SIZE) break;
  }
  for (const w of ['a', 'i']) if (!seen.has(w)) common.unshift(w);

  // --- All-Include: ENABLE ∪ SOWPODS ∪ long words from words_alpha ∪ common
  const all = new Set<string>();
  for (const w of valid) if (w.length <= ALL_MAX_LEN) all.add(w);
  let longAdded = 0;
  for (const w of lines(alphaRaw)) {
    if (w.length >= LONG_WORD_MIN && w.length <= ALL_MAX_LEN && WORD_RE.test(w) && !all.has(w)) {
      all.add(w);
      longAdded++;
    }
  }
  for (const w of common) all.add(w);
  const allSorted = [...all].sort();

  await writeFile(path.join(dataDir, 'common.txt'), common.join('\n') + '\n', 'utf8');
  await writeFile(path.join(dataDir, 'all_include.txt'), allSorted.join('\n') + '\n', 'utf8');

  const hist = (arr: Iterable<string>) => {
    const h: Record<number, number> = {};
    for (const w of arr) h[w.length] = (h[w.length] ?? 0) + 1;
    return h;
  };
  console.log(`\ncommon.txt:      ${common.length} words`);
  console.log('  by length:', JSON.stringify(hist(common)));
  console.log(`all_include.txt: ${allSorted.length} words (+${longAdded} long words from words_alpha)`);
  console.log('  by length:', JSON.stringify(hist(allSorted)));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
