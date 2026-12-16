import type { WordDefinitionDto, WordMeaningDto } from '@wordfight/shared';
import type { Dictionaries } from './Dictionary';

interface FreeDictEntry {
  phonetic?: string;
  phonetics?: { text?: string; audio?: string }[];
  meanings?: {
    partOfSpeech?: string;
    definitions?: { definition?: string; example?: string }[];
  }[];
}

const MAX_CACHE = 2000;
const cache = new Map<string, Omit<WordDefinitionDto, 'inCommon' | 'inAllInclude' | 'frequencyRank'>>();

/**
 * Fetches IPA transcription and brief definitions from dictionaryapi.dev with
 * an in-memory cache and graceful fallback when offline or unavailable.
 */
export async function lookupDefinition(rawWord: string, dicts: Dictionaries): Promise<WordDefinitionDto> {
  const word = rawWord.trim().toLowerCase().replace(/[^a-z]/g, '');
  const inCommon = dicts.common.has(word);
  const inAllInclude = dicts.all_include.has(word);
  const rank = dicts.common.rankOf(word);
  const frequencyRank = rank === null ? null : rank + 1;

  const base = { word, inCommon, inAllInclude, frequencyRank };
  const cached = cache.get(word);
  if (cached) return { ...cached, ...base };

  let phonetic: string | null = null;
  let audioUrl: string | null = null;
  const meanings: WordMeaningDto[] = [];

  if (word.length > 0) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as FreeDictEntry[];
        const first = data[0];
        if (first) {
          phonetic =
            first.phonetic ||
            first.phonetics?.find((p) => p.text)?.text ||
            null;
          audioUrl = first.phonetics?.find((p) => p.audio)?.audio || null;
          for (const m of first.meanings ?? []) {
            const defs = (m.definitions ?? [])
              .filter((d): d is { definition: string; example?: string } => Boolean(d.definition))
              .slice(0, 3)
              .map((d) => ({ definition: d.definition, ...(d.example ? { example: d.example } : {}) }));
            if (defs.length > 0) {
              meanings.push({ partOfSpeech: m.partOfSpeech ?? 'word', definitions: defs });
            }
          }
        }
      }
    } catch {
      // Offline or upstream timeout — return metadata from local dictionaries.
    }
  }

  const entry = { word, phonetic, audioUrl, meanings };
  if (meanings.length > 0 || phonetic) {
    if (cache.size >= MAX_CACHE) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(word, entry);
  }
  return { ...entry, ...base };
}
