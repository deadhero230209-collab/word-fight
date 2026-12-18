import type { WordDefinitionDto, WordMeaningDto } from '@wordfight/shared';
import type { Dictionaries } from './Dictionary';
import type { CachedWordDefinition, Store } from '../store/Store';

interface FreeDictEntry {
  phonetic?: string;
  phonetics?: { text?: string; audio?: string }[];
  meanings?: {
    partOfSpeech?: string;
    definitions?: { definition?: string; example?: string }[];
  }[];
}

interface WiktionarySection {
  partOfSpeech?: string;
  definitions?: {
    definition?: string;
    parsedExamples?: { example?: string }[];
    examples?: string[];
  }[];
}

const HEADERS = {
  'User-Agent': 'WordFightApp/1.0 (https://word-fight-wdr9.onrender.com)',
  Accept: 'application/json',
};

async function fetchJson<T>(url: string, timeoutMs = 5000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchFreeDict(word: string) {
  const data = await fetchJson<FreeDictEntry[]>(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    4500,
  );
  const first = data?.[0];
  if (!first) return null;
  const phonetic = first.phonetic || first.phonetics?.find((p) => p.text)?.text || null;
  const audioUrl = first.phonetics?.find((p) => p.audio)?.audio || null;
  const meanings: WordMeaningDto[] = [];
  for (const m of first.meanings ?? []) {
    const defs = (m.definitions ?? [])
      .filter((d): d is { definition: string; example?: string } => Boolean(d.definition))
      .slice(0, 3)
      .map((d) => ({
        definition: d.definition,
        ...(d.example ? { example: d.example } : {}),
      }));
    if (defs.length > 0) {
      meanings.push({ partOfSpeech: m.partOfSpeech ?? 'word', definitions: defs });
    }
  }
  return meanings.length > 0 || phonetic ? { phonetic, audioUrl, meanings } : null;
}

async function fetchWiktionary(word: string) {
  const data = await fetchJson<Record<string, WiktionarySection[]>>(
    `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`,
    5000,
  );
  const en = data?.en;
  if (!Array.isArray(en) || en.length === 0) return null;
  const meanings: WordMeaningDto[] = [];
  for (const sec of en.slice(0, 3)) {
    const defs: { definition: string; example?: string }[] = [];
    for (const d of sec.definitions ?? []) {
      const text = stripHtml(d.definition ?? '');
      if (!text) continue;
      const rawEx = d.parsedExamples?.[0]?.example ?? d.examples?.[0];
      const example = rawEx ? stripHtml(rawEx) : undefined;
      defs.push(example ? { definition: text, example } : { definition: text });
      if (defs.length >= 2) break;
    }
    if (defs.length > 0) {
      meanings.push({ partOfSpeech: sec.partOfSpeech ?? 'word', definitions: defs });
    }
  }
  return meanings.length > 0 ? { phonetic: null, audioUrl: null, meanings } : null;
}

async function fetchRussianTranslation(
  word: string,
): Promise<{ translationRu: string | null; synonymsRu: string[] }> {
  // 1. Google Translate public gtx endpoint (fast + returns dictionary synonyms)
  const gtx = await fetchJson<unknown[]>(
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ru&dt=t&dt=bd&q=${encodeURIComponent(word)}`,
    4000,
  );
  if (Array.isArray(gtx)) {
    const mainParts = Array.isArray(gtx[0]) ? gtx[0] : [];
    const primary = mainParts
      .map((row) => (Array.isArray(row) && typeof row[0] === 'string' ? row[0] : ''))
      .join('')
      .trim();
    const syns: string[] = [];
    if (Array.isArray(gtx[1])) {
      for (const group of gtx[1]) {
        if (Array.isArray(group) && Array.isArray(group[1])) {
          for (const s of group[1]) {
            if (typeof s === 'string' && s.trim() && !syns.includes(s.trim())) {
              syns.push(s.trim());
            }
          }
        }
      }
    }
    const cleanPrimary = primary && primary.toLowerCase() !== word ? primary : null;
    if (cleanPrimary || syns.length > 0) {
      const filteredSyns = syns.filter((s) => s.toLowerCase() !== cleanPrimary?.toLowerCase()).slice(0, 5);
      return {
        translationRu: cleanPrimary ?? filteredSyns[0] ?? null,
        synonymsRu: cleanPrimary ? filteredSyns : filteredSyns.slice(1),
      };
    }
  }

  // 2. MyMemory fallback
  const mm = await fetchJson<{ responseData?: { translatedText?: string } }>(
    `https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=en|ru`,
    4000,
  );
  const tr = mm?.responseData?.translatedText?.trim();
  if (tr && tr.toLowerCase() !== word) {
    return { translationRu: tr, synonymsRu: [] };
  }
  return { translationRu: null, synonymsRu: [] };
}

/**
 * Fetches IPA transcription, Russian translation, English definitions, and examples.
 * Uses persistent Store cache + dictionaryapi.dev + Wiktionary fallback + RU translation.
 */
export async function lookupDefinition(
  rawWord: string,
  dicts: Dictionaries,
  store?: Store,
): Promise<WordDefinitionDto> {
  const word = rawWord.trim().toLowerCase().replace(/[^a-z]/g, '');
  const inCommon = dicts.common.has(word);
  const inAllInclude = dicts.all_include.has(word);
  const rank = dicts.common.rankOf(word);
  const frequencyRank = rank === null ? null : rank + 1;

  const base = { word, inCommon, inAllInclude, frequencyRank };
  if (!word) {
    return { ...base, phonetic: null, audioUrl: null, translationRu: null, synonymsRu: [], meanings: [] };
  }

  const cached = store?.getCachedDefinition(word);
  if (cached && (cached.meanings.length > 0 || cached.translationRu)) {
    return {
      ...base,
      phonetic: cached.phonetic,
      audioUrl: cached.audioUrl,
      translationRu: cached.translationRu,
      synonymsRu: cached.synonymsRu ?? [],
      meanings: cached.meanings,
    };
  }

  // Run English dictionary + Russian translation in parallel
  const [dictPrimary, ru] = await Promise.all([
    fetchFreeDict(word),
    fetchRussianTranslation(word),
  ]);

  let dictResult = dictPrimary;
  if (!dictResult || dictResult.meanings.length === 0) {
    const wiki = await fetchWiktionary(word);
    if (wiki) {
      dictResult = {
        phonetic: dictResult?.phonetic ?? wiki.phonetic,
        audioUrl: dictResult?.audioUrl ?? wiki.audioUrl,
        meanings: wiki.meanings,
      };
    }
  }

  const resolved: CachedWordDefinition = {
    phonetic: dictResult?.phonetic ?? null,
    audioUrl: dictResult?.audioUrl ?? null,
    translationRu: ru.translationRu,
    synonymsRu: ru.synonymsRu,
    meanings: dictResult?.meanings ?? [],
    cachedAt: new Date().toISOString(),
  };

  if (resolved.meanings.length > 0 || resolved.translationRu || resolved.phonetic) {
    store?.saveCachedDefinition(word, resolved);
  }

  return {
    ...base,
    phonetic: resolved.phonetic,
    audioUrl: resolved.audioUrl,
    translationRu: resolved.translationRu,
    synonymsRu: resolved.synonymsRu,
    meanings: resolved.meanings,
  };
}
