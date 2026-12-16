'use client';

import { useEffect, useState } from 'react';
import {
  getLevelInfo,
  MODE_CONFIG,
  MODES,
  type GameMode,
  type MatchSummaryDto,
  type ProfileDto,
} from '@wordfight/shared';
import { api } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';
import { EloChart } from './EloChart';
import { LevelBadge, PlayerAvatar } from './LevelBadge';
import { WordDefinitionCard } from './WordModal';

export function ProfileView({ userId }: { userId: string }) {
  const globalMode = useGameStore((s) => s.mode);
  const me = useGameStore((s) => s.me);
  const vocab = useGameStore((s) => s.vocab);
  const removeVocabWord = useGameStore((s) => s.removeVocabWord);

  const [mode, setMode] = useState<GameMode>(globalMode);
  const [profile, setProfile] = useState<ProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [expandedMatch, setExpandedMatch] = useState<MatchSummaryDto | null>(null);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);

  const isOwn = me?.user.id === userId;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr(null);
    api
      .profile(userId, mode)
      .then((p) => alive && setProfile(p))
      .catch((e) => alive && setErr(e instanceof Error ? e.message : 'Профиль не найден'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [userId, mode]);

  const inspectMatch = async (matchId: string) => {
    if (expandedMatch?.id === matchId) {
      setExpandedMatch(null);
      return;
    }
    try {
      const full = await api.match(matchId);
      setExpandedMatch(full);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="h-36 animate-pulse rounded-3xl bg-white/5" />
        <div className="h-52 animate-pulse rounded-3xl bg-white/5" />
      </div>
    );
  }

  if (err || !profile) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center text-rose-200">
        {err ?? 'Игрок не найден'}
      </div>
    );
  }

  const levelInfo = getLevelInfo(profile.rating.elo);

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-pop-in">
      {/* Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 rounded-3xl border border-white/10 bg-[#12161f] p-6">
        <div className="flex items-center gap-4">
          <PlayerAvatar username={profile.user.username} size="lg" />
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-black text-white">{profile.user.username}</h1>
              {isOwn && (
                <span className="rounded-md bg-orange-500/20 px-2 py-0.5 text-[10px] font-black uppercase text-orange-300">
                  Ваш профиль
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
              <span>
                Level {levelInfo.level} · {levelInfo.title}
              </span>
              <span>Пик Elo: {profile.rating.bestElo}</span>
              {profile.rating.currentStreak !== 0 && (
                <span
                  className={
                    profile.rating.currentStreak > 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'
                  }
                >
                  Серия: {profile.rating.currentStreak > 0 ? `+${profile.rating.currentStreak}W` : `${profile.rating.currentStreak}L`}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex rounded-xl border border-white/10 bg-[#0b0d12] p-1">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  mode === m ? 'bg-[#ff5500] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {MODE_CONFIG[m].label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2.5">
            <LevelBadge elo={profile.rating.elo} size="lg" />
            <div className="text-right">
              <div className="text-2xl font-black tabular-nums text-white">{profile.rating.elo}</div>
              <div className="text-[11px] font-semibold text-zinc-500">
                {profile.rating.wins}W / {profile.rating.losses}L
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/8 bg-[#12161f] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Винрейт</div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-white">
            {profile.rating.matchesPlayed ? `${Math.round(profile.stats.winrate * 100)}%` : '—'}
          </div>
          <div className="mt-0.5 text-xs text-zinc-500">
            Ranked: {profile.stats.rankedMatches} · Тренир.: {profile.stats.practiceMatches}
          </div>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#12161f] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Самое длинное слово
          </div>
          <div className="mt-1.5 truncate font-mono text-xl font-black text-amber-300">
            {profile.stats.longestWord ?? '—'}
          </div>
          <div className="mt-0.5 text-xs text-zinc-500">
            {profile.stats.longestWord ? `${profile.stats.longestWord.length} букв` : 'Нет данных'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#12161f] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Средняя скорость
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-emerald-300">
            {profile.stats.avgResponseMs !== null
              ? `${(profile.stats.avgResponseMs / 1000).toFixed(2)}s`
              : '—'}
          </div>
          <div className="mt-0.5 text-xs text-zinc-500">на одно слово</div>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#12161f] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Всего слов
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-white">
            {profile.stats.wordsTyped}
          </div>
          <div className="mt-0.5 text-xs text-zinc-500">в режиме {MODE_CONFIG[mode].label}</div>
        </div>
      </div>

      {/* Elo Chart */}
      <div className="rounded-3xl border border-white/10 bg-[#12161f] p-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-black text-white">История рейтинга Elo</h2>
          <span className="text-xs text-zinc-500">{MODE_CONFIG[mode].label}</span>
        </div>
        <EloChart points={profile.eloHistory} />
      </div>

      {/* Selected word definition card */}
      {selectedWord && (
        <WordDefinitionCard word={selectedWord} onClose={() => setSelectedWord(null)} />
      )}

      {/* Own Personal Vocab List */}
      {isOwn && (
        <div className="rounded-3xl border border-white/10 bg-[#12161f] p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-black text-white">
                Личный список повторения ({vocab.length})
              </h2>
              <p className="text-xs text-zinc-400">
                Слова, сохранённые в Post-Match Review. Нажмите на слово для транскрипции и перевода.
              </p>
            </div>
          </div>

          {vocab.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">
              Список пока пуст — после матча кликайте на незнакомые слова соперника и добавляйте их на ★.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {vocab.map((v) => (
                <div
                  key={v.word}
                  className="flex items-start justify-between gap-2 rounded-xl border border-white/8 bg-[#0b0d12] p-3"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedWord(v.word)}
                    className="min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-white group-hover:text-[#ff5500]">
                        {v.word}
                      </span>
                      {v.phonetic && (
                        <span className="truncate font-mono text-[11px] text-amber-300/80">
                          {v.phonetic}
                        </span>
                      )}
                    </div>
                    {v.definition && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">{v.definition}</p>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeVocabWord(v.word)}
                    title="Удалить (выучено)"
                    className="rounded-md px-1.5 py-0.5 text-xs text-zinc-500 hover:bg-white/10 hover:text-rose-300 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Match History */}
      <div className="rounded-3xl border border-white/10 bg-[#12161f] p-6">
        <h2 className="text-base font-black text-white">Последние матчи ({profile.recentMatches.length})</h2>
        {profile.recentMatches.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">Матчей в этом дивизионе ещё не было.</p>
        ) : (
          <div className="mt-4 space-y-2">
            {profile.recentMatches.map((m) => {
              const isP1 = m.players.p1.id === userId;
              const won = (isP1 && m.winnerSeat === 'p1') || (!isP1 && m.winnerSeat === 'p2');
              const opp = isP1 ? m.players.p2 : m.players.p1;
              const myScore = isP1 ? m.scoreP1 : m.scoreP2;
              const oppScore = isP1 ? m.scoreP2 : m.scoreP1;
              const delta = isP1 ? m.eloDeltaP1 : m.eloDeltaP2;
              const isOpen = expandedMatch?.id === m.id;

              return (
                <div key={m.id} className="rounded-2xl border border-white/8 bg-[#0b0d12]">
                  <button
                    type="button"
                    onClick={() => void inspectMatch(m.id)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-12 rounded-lg py-1 text-center text-xs font-black uppercase ${
                          won
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {won ? 'WIN' : 'LOSS'}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-white">
                          vs {opp.username}{' '}
                          <span className="text-xs font-medium text-zinc-500">
                            · {m.kind === 'ranked' ? 'Ranked' : m.kind === 'bot' ? `Bot Lvl ${m.botLevel}` : 'Private'}
                          </span>
                        </div>
                        <div className="text-xs text-zinc-500">
                          Макс. длина: {m.maxWordLength} · {new Date(m.endedAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="font-mono text-base font-black text-white">
                        {myScore} : {oppScore}
                      </span>
                      {m.kind === 'ranked' && (
                        <span
                          className={`min-w-14 text-right font-mono text-sm font-black ${
                            delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {delta >= 0 ? `+${delta}` : delta} Elo
                        </span>
                      )}
                      <span className="text-xs text-zinc-500">{isOpen ? '▲' : '▼'}</span>
                    </div>
                  </button>

                  {isOpen && expandedMatch?.words && (
                    <div className="border-t border-white/8 px-4 py-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Слова матча (кликните для разбора)
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {expandedMatch.words.map((w, idx) => {
                          const mine = (isP1 && w.by === 'p1') || (!isP1 && w.by === 'p2');
                          return (
                            <button
                              key={`${w.round}-${w.word}-${idx}`}
                              type="button"
                              onClick={() => setSelectedWord(w.word)}
                              className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition-colors cursor-pointer ${
                                mine
                                  ? 'border-orange-500/30 bg-orange-500/10 text-orange-200 hover:bg-orange-500/20'
                                  : 'border-sky-500/30 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'
                              }`}
                            >
                              {w.word}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
