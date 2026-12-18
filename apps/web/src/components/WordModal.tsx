'use client';

import { useEffect, useState } from 'react';
import { pluralLettersNom, type WordDefinitionDto } from '@wordfight/shared';
import { api } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';

export function WordDefinitionCard({
  word,
  onClose,
}: {
  word: string;
  onClose?: () => void;
}) {
  const [data, setData] = useState<WordDefinitionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const vocab = useGameStore((s) => s.vocab);
  const me = useGameStore((s) => s.me);
  const addVocabWord = useGameStore((s) => s.addVocabWord);
  const removeVocabWord = useGameStore((s) => s.removeVocabWord);
  const [saving, setSaving] = useState(false);

  const normalized = word.trim().toLowerCase();
  const saved = vocab.some((v) => v.word === normalized);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .defineWord(normalized)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [normalized]);

  const toggleSave = async () => {
    if (!me || saving) return;
    setSaving(true);
    try {
      if (saved) {
        await removeVocabWord(normalized);
      } else {
        const summary =
          data?.translationRu ?? data?.meanings[0]?.definitions[0]?.definition ?? null;
        await addVocabWord(normalized, data?.phonetic ?? null, summary);
      }
    } finally {
      setSaving(false);
    }
  };

  const playAudio = () => {
    if (!data?.audioUrl) return;
    const audio = new Audio(data.audioUrl);
    void audio.play().catch(() => {});
  };

  return (
    <div className="rounded-2xl border border-white/12 bg-[#161b26] p-5 shadow-xl animate-pop-in">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-2xl font-black tracking-tight text-white">{normalized}</h3>
            {data?.phonetic && (
              <span className="font-mono text-sm text-amber-300">{data.phonetic}</span>
            )}
            {data?.audioUrl && (
              <button
                type="button"
                onClick={playAudio}
                title="Произношение"
                className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
              >
                🔊
              </button>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span className="rounded-md bg-white/8 px-2 py-0.5 text-zinc-300">
              {pluralLettersNom(normalized.length)}
            </span>
            {data?.inCommon && (
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                Common{data.frequencyRank ? ` #${data.frequencyRank}` : ''}
              </span>
            )}
            {data && !data.inCommon && data.inAllInclude && (
              <span className="rounded-md bg-orange-500/15 px-2 py-0.5 text-orange-300">
                All-Include (редкое)
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {me && (
            <button
              type="button"
              disabled={saving}
              onClick={toggleSave}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                saved
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border border-orange-500/40 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25'
              }`}
            >
              {saved ? '✓ В повторении' : '+ В словарь'}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть"
              className="rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="space-y-2">
            <div className="h-4 w-1/3 animate-pulse rounded bg-white/10" />
            <div className="h-3 w-5/6 animate-pulse rounded bg-white/8" />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Russian translation */}
            {data?.translationRu && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Перевод
                </div>
                <div className="mt-0.5 text-base font-black text-white">
                  {data.translationRu}
                </div>
                {data.synonymsRu.length > 0 && (
                  <div className="mt-1 text-xs text-emerald-100/80">
                    Также: {data.synonymsRu.join(', ')}
                  </div>
                )}
              </div>
            )}

            {/* English definitions + examples */}
            {data && data.meanings.length > 0 ? (
              <div className="space-y-3">
                {data.meanings.slice(0, 3).map((m, idx) => (
                  <div key={`${m.partOfSpeech}-${idx}`}>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      {m.partOfSpeech}
                    </div>
                    <ul className="mt-1 space-y-1.5 text-sm text-zinc-200">
                      {m.definitions.map((d, di) => (
                        <li key={di} className="leading-snug">
                          <span className="mr-1.5 text-zinc-500">{di + 1}.</span>
                          {d.definition}
                          {d.example && (
                            <div className="mt-0.5 pl-4 text-xs italic text-zinc-400">
                              “{d.example}”
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : !data?.translationRu ? (
              <p className="text-sm text-zinc-400">
                Статья для этой редкой словоформы пока недоступна. Вы всё равно можете сохранить
                слово в личный список повторения.
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
