'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  getLevel,
  getLevelInfo,
  levelProgress,
  MODE_CONFIG,
  pluralLettersNom,
  type EloChange,
  type MatchEndPayload,
  type MatchWordEntry,
  type Seat,
} from '@wordfight/shared';
import { useGameStore } from '@/store/useGameStore';
import { LevelBadge, PlayerAvatar } from './LevelBadge';
import { WordDefinitionCard } from './WordModal';

const REASON_LABEL: Record<MatchEndPayload['reason'], string> = {
  score: 'По очкам',
  hp: 'KO по HP (закончились жизни)',
  forfeit: 'Сдача соперника',
  disconnect: 'Разрыв соединения',
};

function AnimatedEloPanel({ change }: { change: EloChange }) {
  const [shownElo, setShownElo] = useState(change.before);

  useEffect(() => {
    const start = performance.now();
    const dur = 950;
    let raf = 0;
    const step = (ts: number) => {
      const t = Math.min(1, (ts - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setShownElo(Math.round(change.before + (change.after - change.before) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [change.before, change.after]);

  const lvlBefore = getLevel(change.before);
  const lvlAfter = getLevel(change.after);
  const info = getLevelInfo(shownElo);
  const prog = levelProgress(shownElo);
  const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#161b26] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <LevelBadge elo={shownElo} size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xl sm:text-3xl font-black tabular-nums text-white">
                {shownElo} Elo
              </span>
              <span
                className={`rounded-lg px-2.5 py-0.5 text-sm font-black tabular-nums ${
                  change.delta >= 0
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {fmt(change.delta)}
              </span>
              {lvlAfter > lvlBefore && (
                <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-xs font-black uppercase text-amber-300 animate-bounce">
                  LEVEL UP!
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-400">
              <span>
                Level {info.level} · {info.title}
              </span>
              {change.calibration && (
                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                  Калибровка (K=90)
                </span>
              )}
              {change.diminishedNote && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  {change.diminishedNote}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <div className="rounded-xl border border-white/8 bg-[#0b0d12] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">База</div>
            <div className="font-black text-white">{fmt(change.base)}</div>
          </div>
          <div className="rounded-xl border border-white/8 bg-[#0b0d12] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">
              Отрыв ×{change.multiplier.toFixed(2)}
            </div>
            <div className="font-black text-amber-300">{fmt(change.margin)}</div>
          </div>
          <div className="rounded-xl border border-white/8 bg-[#0b0d12] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Итого</div>
            <div
              className={`font-black ${change.delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}
            >
              {fmt(change.delta)} Elo
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/8">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${Math.max(4, prog * 100)}%`,
              backgroundColor: info.color,
              boxShadow: `0 0 12px ${info.color}88`,
            }}
          />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] font-semibold text-zinc-500">
          <span>{info.min}</span>
          <span>
            {Number.isFinite(info.max)
              ? `До Level ${info.level + 1}: ${info.max + 1} Elo`
              : 'Максимальный уровень'}
          </span>
        </div>
      </div>
    </div>
  );
}

export function PostMatchReview({ end }: { end: MatchEndPayload }) {
  const router = useRouter();
  const clearMatchEnd = useGameStore((s) => s.clearMatchEnd);
  const startBot = useGameStore((s) => s.startBot);
  const joinQueue = useGameStore((s) => s.joinQueue);
  const createRoom = useGameStore((s) => s.createRoom);
  const requestRematch = useGameStore((s) => s.requestRematch);
  const rematchRequestedBy = useGameStore((s) => s.rematchRequestedBy);
  const lastPlayConfig = useGameStore((s) => s.lastPlayConfig);
  const vocab = useGameStore((s) => s.vocab);
  const addVocabWord = useGameStore((s) => s.addVocabWord);
  const removeVocabWord = useGameStore((s) => s.removeVocabWord);

  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [rematchErr, setRematchErr] = useState<string | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const mySeat: Seat = end.youAre;
  const oppSeat: Seat = mySeat === 'p1' ? 'p2' : 'p1';
  const iWon = end.winner === mySeat;
  const myInfo = end.players[mySeat];
  const oppInfo = end.players[oppSeat];
  const myScore = mySeat === 'p1' ? end.scoreP1 : end.scoreP2;
  const oppScore = oppSeat === 'p1' ? end.scoreP1 : end.scoreP2;
  const myHp = mySeat === 'p1' ? end.hpP1 : end.hpP2;
  const oppHp = oppSeat === 'p1' ? end.hpP1 : end.hpP2;
  const myEloChange = end.elo?.[mySeat] ?? null;

  const iRequestedRematch = rematchRequestedBy.includes(mySeat);
  const oppRequestedRematch = rematchRequestedBy.includes(oppSeat);

  const savedSet = useMemo(() => new Set(vocab.map((v) => v.word)), [vocab]);

  const rounds = useMemo(() => {
    const map = new Map<
      number,
      { round: number; length: number; mine?: MatchWordEntry; opp?: MatchWordEntry }
    >();
    for (const w of end.words) {
      let row = map.get(w.round);
      if (!row) {
        row = { round: w.round, length: w.length };
        map.set(w.round, row);
      }
      if (w.by === mySeat) row.mine = w;
      else row.opp = w;
    }
    return [...map.values()].sort((a, b) => a.round - b.round);
  }, [end.words, mySeat]);

  const handleRematch = async () => {
    if (end.kind === 'bot') {
      clearMatchEnd();
      startBot(oppInfo.botLevel ?? lastPlayConfig?.botLevel ?? 5, end.mode);
    } else if (end.kind === 'ranked') {
      clearMatchEnd();
      joinQueue(end.mode);
      router.push('/');
    } else {
      setRematchErr(null);
      const res = await requestRematch(end.matchId);
      if (!res.ok) setRematchErr(res.error ?? 'Не удалось начать реванш');
    }
  };

  const handleNewPrivateRoom = async () => {
    setCreatingRoom(true);
    const s = end.settings;
    const res = await createRoom(end.mode, {
      roundSeconds: s ? Math.round(s.roundMs / 1000) : 15,
      hp: s?.hp ?? 3,
      startLength: s?.startLength ?? 3,
      targetScore: s?.targetScore ?? 10,
    });
    setCreatingRoom(false);
    if (res.ok && res.code) {
      clearMatchEnd();
      router.push(`/room/${res.code}`);
    }
  };

  const handleLobby = () => {
    clearMatchEnd();
    router.push('/');
  };

  const toggleQuickSave = (word: string) => {
    if (savedSet.has(word)) void removeVocabWord(word);
    else void addVocabWord(word);
  };

  const wordPill = (entry: MatchWordEntry, tone: 'mine' | 'opp') => (
    <div className="inline-flex items-center gap-1.5 min-w-0">
      <button
        type="button"
        onClick={() => setSelectedWord(entry.word)}
        className={`truncate max-w-[170px] sm:max-w-none rounded-lg px-2.5 py-1 font-mono text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
          selectedWord === entry.word
            ? tone === 'mine'
              ? 'bg-[#ff5500] text-white'
              : 'bg-sky-500 text-white'
            : tone === 'mine'
              ? 'bg-orange-500/12 text-orange-200 hover:bg-orange-500/25'
              : 'bg-sky-500/12 text-sky-200 hover:bg-sky-500/25'
        }`}
      >
        {entry.word}
      </button>
      <span className="shrink-0 text-[11px] tabular-nums text-zinc-500">
        {(entry.responseMs / 1000).toFixed(1)}s
      </span>
      <button
        type="button"
        onClick={() => toggleQuickSave(entry.word)}
        title={savedSet.has(entry.word) ? 'Убрать из повторения' : 'В список повторения'}
        className={`shrink-0 px-1 text-base leading-none cursor-pointer ${
          savedSet.has(entry.word) ? 'text-amber-400' : 'text-zinc-500 hover:text-amber-300'
        }`}
      >
        {savedSet.has(entry.word) ? '★' : '☆'}
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5 animate-pop-in">
      {/* Banner */}
      <div
        className={`rounded-3xl border p-5 sm:p-8 shadow-2xl ${
          iWon
            ? 'border-emerald-500/35 bg-gradient-to-br from-emerald-950/50 via-[#12161f] to-[#12161f]'
            : 'border-rose-500/35 bg-gradient-to-br from-rose-950/45 via-[#12161f] to-[#12161f]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div
              className={`inline-block rounded-full px-3 py-1 text-xs font-black uppercase tracking-widest ${
                iWon ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {MODE_CONFIG[end.mode].label} ·{' '}
              {end.kind === 'ranked' ? 'Рейтинг 1v1' : end.kind === 'bot' ? 'Тренировка с ботом' : 'Приватный матч'}
            </div>
            <h1 className="mt-2 text-3xl sm:text-4xl font-black tracking-tight text-white">
              {iWon ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              {REASON_LABEL[end.reason]} · Макс. длина:{' '}
              <span className="font-bold text-white">{pluralLettersNom(end.maxWordLength)}</span>
            </p>
          </div>

          <div className="flex items-center justify-around sm:justify-center gap-4 rounded-2xl border border-white/10 bg-[#0b0d12]/80 px-4 py-3">
            <div className="text-center min-w-0">
              <div className="flex items-center justify-center gap-2">
                <PlayerAvatar username={myInfo.username} size="sm" />
                <span className="truncate max-w-[100px] text-sm font-bold text-white">
                  {myInfo.username}
                </span>
              </div>
              <div className="mt-1 text-3xl font-black tabular-nums text-white">{myScore}</div>
              <div className="text-[11px] text-rose-400">{'♥'.repeat(myHp) || '0 HP'}</div>
            </div>
            <div className="text-xl font-black text-zinc-600">:</div>
            <div className="text-center min-w-0">
              <div className="flex items-center justify-center gap-2">
                <PlayerAvatar username={oppInfo.username} isBot={oppInfo.isBot} size="sm" />
                <span className="truncate max-w-[100px] text-sm font-bold text-zinc-200">
                  {oppInfo.username}
                </span>
              </div>
              <div className="mt-1 text-3xl font-black tabular-nums text-zinc-300">{oppScore}</div>
              <div className="text-[11px] text-rose-400">{'♥'.repeat(oppHp) || '0 HP'}</div>
            </div>
          </div>
        </div>

        {myEloChange && (
          <div className="mt-5">
            <AnimatedEloPanel change={myEloChange} />
          </div>
        )}

        {end.kind === 'private' && oppRequestedRematch && !iRequestedRematch && (
          <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-2.5 text-sm font-bold text-emerald-200 animate-pulse">
            🔥 {oppInfo.username} предлагает реванш! Нажмите кнопку ниже, чтобы начать сразу.
          </div>
        )}
        {rematchErr && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
            {rematchErr}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={end.kind === 'private' && iRequestedRematch}
            onClick={() => void handleRematch()}
            className="rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] px-5 py-3 text-sm font-black uppercase tracking-wider text-white shadow-lg shadow-orange-600/25 hover:brightness-110 disabled:opacity-60 transition-all cursor-pointer"
          >
            {end.kind === 'bot'
              ? 'Реванш с ботом'
              : end.kind === 'ranked'
                ? 'Снова в рейтинг'
                : iRequestedRematch
                  ? 'Ждём ответа соперника...'
                  : oppRequestedRematch
                    ? 'Принять реванш!'
                    : 'Реванш 1v1'}
          </button>

          {end.kind === 'private' && (
            <button
              type="button"
              disabled={creatingRoom}
              onClick={() => void handleNewPrivateRoom()}
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-3 text-sm font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
            >
              Новая комната
            </button>
          )}

          <button
            type="button"
            onClick={handleLobby}
            className="rounded-xl border border-white/12 bg-white/5 px-5 py-3 text-sm font-bold text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            В лобби
          </button>
          <Link
            href="/profile"
            onClick={clearMatchEnd}
            className="rounded-xl border border-white/12 bg-white/5 px-5 py-3 text-sm font-bold text-zinc-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            Профиль и словарь
          </Link>
        </div>
      </div>

      {/* Selected word translation & definition */}
      {selectedWord && (
        <WordDefinitionCard word={selectedWord} onClose={() => setSelectedWord(null)} />
      )}

      {/* Post-Match Word Review */}
      <div className="rounded-3xl border border-white/10 bg-[#12161f] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-black text-white">Разбор слов матча</h2>
            <p className="text-xs text-zinc-400">
              Нажмите на любое слово, чтобы увидеть перевод, транскрипцию и пример, или сохраните на ★
            </p>
          </div>
          <span className="rounded-lg bg-white/5 px-3 py-1 text-xs font-semibold text-zinc-400">
            Всего слов: {end.words.length}
          </span>
        </div>

        {rounds.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-500">В этом матче не было введено ни одного слова.</p>
        ) : (
          <>
            {/* Mobile cards (< sm): zero clipping of star button */}
            <div className="mt-4 space-y-2.5 sm:hidden">
              {rounds.map((r) => (
                <div
                  key={r.round}
                  className="rounded-2xl border border-white/8 bg-[#0b0d12] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    <span>Раунд #{r.round}</span>
                    <span>{pluralLettersNom(r.length)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-400">Вы:</span>
                    {r.mine ? wordPill(r.mine, 'mine') : <span className="text-xs text-zinc-600">— не успели</span>}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate max-w-[90px] text-xs text-zinc-400">
                      {oppInfo.username}:
                    </span>
                    {r.opp ? wordPill(r.opp, 'opp') : <span className="text-xs text-zinc-600">— не успел</span>}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table (sm+) */}
            <div className="mt-4 hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/8 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    <th className="py-2.5 pr-3">Раунд</th>
                    <th className="py-2.5 pr-3">Длина</th>
                    <th className="py-2.5 pr-3">Ваше слово ({myInfo.username})</th>
                    <th className="py-2.5">Слово соперника ({oppInfo.username})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rounds.map((r) => (
                    <tr key={r.round} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-3 font-mono text-xs text-zinc-500">#{r.round}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-zinc-400">{r.length}</td>
                      <td className="py-2.5 pr-3">
                        {r.mine ? wordPill(r.mine, 'mine') : <span className="text-xs text-zinc-600">— не успели</span>}
                      </td>
                      <td className="py-2.5">
                        {r.opp ? wordPill(r.opp, 'opp') : <span className="text-xs text-zinc-600">— не успел</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
