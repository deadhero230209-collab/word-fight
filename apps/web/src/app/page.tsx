'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  botElo,
  getLevelInfo,
  MODE_CONFIG,
  MODES,
  type GameMode,
  type LeaderboardEntryDto,
  type MatchSummaryDto,
} from '@wordfight/shared';
import { api } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';
import { GuestGate } from '@/components/GuestGate';
import { LevelBadge } from '@/components/LevelBadge';
import { PrivateRoomModal } from '@/components/PrivateRoomModal';

const BOT_DESCRIPTIONS: Record<number, { name: string; vocab: string; wpm: string }> = {
  1: { name: 'Ada Bot', vocab: 'Топ-3 000 слов', wpm: '35–40 WPM' },
  2: { name: 'Turing Bot', vocab: 'Топ-3 000 слов', wpm: '40–45 WPM' },
  3: { name: 'Lexa Bot', vocab: 'Топ-8 000 слов', wpm: '50–58 WPM' },
  4: { name: 'Webster Bot', vocab: 'Топ-8 000 слов', wpm: '58–65 WPM' },
  5: { name: 'Oxford Bot', vocab: 'Топ-15 000 слов', wpm: '65–72 WPM' },
  6: { name: 'Collins Bot', vocab: 'Топ-15 000 слов', wpm: '72–80 WPM' },
  7: { name: 'Scrabbler Bot', vocab: 'Весь Common', wpm: '80–88 WPM' },
  8: { name: 'Murray Bot', vocab: 'Весь Common', wpm: '88–95 WPM' },
  9: { name: 'Roget Bot', vocab: 'Полный словарь', wpm: '95–105 WPM' },
  10: { name: 'Johnson Bot', vocab: 'Полный словарь', wpm: '105–115 WPM' },
};

export default function LobbyPage() {
  const ready = useGameStore((s) => s.ready);
  const me = useGameStore((s) => s.me);
  const token = useGameStore((s) => s.token);
  const mode = useGameStore((s) => s.mode);
  const setMode = useGameStore((s) => s.setMode);
  const connected = useGameStore((s) => s.connected);
  const queue = useGameStore((s) => s.queue);
  const activeMatch = useGameStore((s) => s.activeMatch);
  const hostedRoom = useGameStore((s) => s.hostedRoom);
  const joinQueue = useGameStore((s) => s.joinQueue);
  const leaveQueue = useGameStore((s) => s.leaveQueue);
  const startBot = useGameStore((s) => s.startBot);

  const [botLevel, setBotLevel] = useState(4);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [topToday, setTopToday] = useState<LeaderboardEntryDto[]>([]);
  const [recentMatches, setRecentMatches] = useState<MatchSummaryDto[]>([]);
  const [dictStats, setDictStats] = useState<{ common: number; all_include: number } | null>(null);

  useEffect(() => {
    api
      .health()
      .then((h) => setDictStats(h.dictionaries))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    api
      .topToday(mode)
      .then((rows) => alive && setTopToday(rows))
      .catch(() => alive && setTopToday([]));
    return () => {
      alive = false;
    };
  }, [mode, me]);

  useEffect(() => {
    if (!token) {
      setRecentMatches([]);
      return;
    }
    let alive = true;
    api
      .myMatches(token, 3)
      .then((m) => alive && setRecentMatches(m))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token, me]);

  if (!ready) {
    return (
      <div className="space-y-4 py-8">
        <div className="h-36 animate-pulse rounded-3xl bg-white/5" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="h-52 animate-pulse rounded-3xl bg-white/5" />
          <div className="h-52 animate-pulse rounded-3xl bg-white/5" />
          <div className="h-52 animate-pulse rounded-3xl bg-white/5" />
        </div>
      </div>
    );
  }

  if (!me) {
    return <GuestGate />;
  }

  const botMeta = BOT_DESCRIPTIONS[botLevel];
  const botTargetElo = botElo(botLevel);

  return (
    <div className="space-y-6 animate-pop-in">
      {/* Resume active match banner */}
      {activeMatch && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/12 px-5 py-3.5">
          <div className="text-sm font-bold text-emerald-200">
            У вас идёт активный матч против{' '}
            <span className="text-white">{activeMatch.found.opponent.username}</span>!
          </div>
          <Link
            href="/play"
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black uppercase tracking-wider text-zinc-950 hover:brightness-110"
          >
            Вернуться на арену →
          </Link>
        </div>
      )}

      {/* Large Division Switcher: Common vs All-Include */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-xs font-black uppercase tracking-[0.2em] text-zinc-400">
            Выберите игровой дивизион
          </h1>
          <span className="text-xs text-zinc-500">Раздельные очереди, рейтинги Elo и лидерборды</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {MODES.map((m: GameMode) => {
            const cfg = MODE_CONFIG[m];
            const r = me.ratings[m];
            const info = getLevelInfo(r.elo);
            const selected = mode === m;
            const dictCount = dictStats?.[m];

            return (
              <button
                key={m}
                type="button"
                onClick={() => !queue.inQueue && setMode(m)}
                disabled={queue.inQueue && !selected}
                className={`group relative overflow-hidden rounded-3xl border p-5 text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  selected
                    ? 'border-[#ff5500] bg-gradient-to-br from-[#ff5500]/16 via-[#151a25] to-[#12161f] shadow-[0_0_32px_rgba(255,85,0,0.16)]'
                    : 'border-white/10 bg-[#12161f] hover:border-white/20'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-black tracking-tight text-white">
                        {cfg.label}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                          m === 'common'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-orange-500/20 text-orange-300'
                        }`}
                      >
                        {cfg.subtitle}
                      </span>
                      {selected && (
                        <span className="rounded-md bg-[#ff5500] px-2 py-0.5 text-[10px] font-black uppercase text-white">
                          Выбран
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                      {cfg.description}
                      {dictCount ? ` В RAM: ${dictCount.toLocaleString('ru-RU')} слов.` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-2xl font-black tabular-nums text-white">{r.elo}</div>
                      <div className="text-[11px] font-semibold text-zinc-400">
                        Lvl {info.level} · {info.title}
                      </div>
                    </div>
                    <LevelBadge elo={r.elo} size="lg" />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/8 pt-3 text-xs text-zinc-400">
                  <span>
                    <strong className="text-white">{r.wins}</strong>W /{' '}
                    <strong className="text-white">{r.losses}</strong>L
                  </span>
                  <span>Потолок: {cfg.lengthCeiling} букв → Sudden Death</span>
                  {r.calibrationLeft > 0 && (
                    <span className="ml-auto rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-300">
                      Калибровка: осталось {r.calibrationLeft}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Three Action Modes */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* 1. Play Ranked */}
        <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-[#12161f] p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-[#ff5500]/15 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-[#ff5500]">
                Ranked 1v1
              </span>
              <span className="text-xs font-semibold text-zinc-500">±30 Elo база</span>
            </div>
            <h2 className="mt-3 text-xl font-black text-white">Рейтинговая дуэль</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              Матчмейкинг по Elo (окно ±100, расширяется на +50 каждые 5с). Отрыв по счёту усиливает
              награду до ×1.40.
            </p>
          </div>

          <div className="mt-6">
            {queue.inQueue ? (
              <div className="space-y-3 rounded-2xl border border-orange-500/35 bg-orange-500/10 p-4">
                <div className="flex items-center justify-between text-xs font-bold text-orange-200">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ff5500] animate-ping" />
                    Поиск соперника ({MODE_CONFIG[queue.mode ?? mode].label})...
                  </span>
                  <span className="font-mono">{Math.floor(queue.waitingMs / 1000)}s</span>
                </div>
                <div className="flex justify-between text-[11px] text-zinc-300">
                  <span>Окно Elo: ±{queue.window}</span>
                  <span>В очереди: {queue.playersInQueue}</span>
                </div>
                <button
                  type="button"
                  onClick={leaveQueue}
                  className="w-full rounded-xl border border-white/15 bg-black/30 py-2 text-xs font-black uppercase tracking-wider text-zinc-200 hover:bg-black/50 cursor-pointer"
                >
                  Отменить поиск
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!connected || Boolean(activeMatch)}
                onClick={() => joinQueue(mode)}
                className="w-full rounded-2xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] px-5 py-4 text-sm font-black uppercase tracking-wider text-white shadow-lg shadow-orange-600/30 hover:brightness-110 disabled:opacity-40 transition-all cursor-pointer"
              >
                Play Ranked ({MODE_CONFIG[mode].label})
              </button>
            )}
          </div>
        </div>

        {/* 2. Train vs Bot */}
        <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-[#12161f] p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-sky-300">
                Train vs Bot
              </span>
              <span className="text-xs font-semibold text-zinc-500">На Elo не влияет</span>
            </div>
            <h2 className="mt-3 text-xl font-black text-white">Тренировка с ботом</h2>

            <div className="mt-4 rounded-2xl border border-white/8 bg-[#0b0d12] p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <LevelBadge elo={botTargetElo} size="sm" showProgress={false} />
                  <div>
                    <div className="text-sm font-black text-white">
                      Level {botLevel} · {botMeta.name}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {botMeta.vocab} · {botMeta.wpm}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-zinc-400">~{botTargetElo}</span>
              </div>

              <div className="mt-3.5">
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={botLevel}
                  onChange={(e) => setBotLevel(Number(e.target.value))}
                  className="wf-slider w-full"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-zinc-500">
                  <span>1 (Новичок)</span>
                  <span>5 (Средний)</span>
                  <span>10 (Мастер)</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <button
              type="button"
              disabled={!connected || Boolean(activeMatch)}
              onClick={() => startBot(botLevel, mode)}
              className="w-full rounded-2xl border border-sky-400/40 bg-sky-500/15 px-5 py-4 text-sm font-black uppercase tracking-wider text-sky-100 hover:bg-sky-500/25 disabled:opacity-40 transition-all cursor-pointer"
            >
              Играть против Bot Lvl {botLevel}
            </button>
          </div>
        </div>

        {/* 3. Play with Friend */}
        <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-[#12161f] p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-emerald-300">
                Private Room
              </span>
              <span className="text-xs font-semibold text-zinc-500">Инвайт-ссылка</span>
            </div>
            <h2 className="mt-3 text-xl font-black text-white">Играть с другом</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              Создайте приватную комнату с кастомным таймером, количеством HP и стартовой длиной
              слова, или войдите по коду приглашения.
            </p>
            {hostedRoom && (
              <div className="mt-3 rounded-xl border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-xs text-orange-200">
                Активная комната: <strong className="font-mono">{hostedRoom.code}</strong> — ждём друга
              </div>
            )}
          </div>

          <div className="mt-6">
            <button
              type="button"
              disabled={!connected || Boolean(activeMatch)}
              onClick={() => setRoomModalOpen(true)}
              className="w-full rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-5 py-4 text-sm font-black uppercase tracking-wider text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-40 transition-all cursor-pointer"
            >
              {hostedRoom ? `Открыть комнату (${hostedRoom.code})` : 'Play with Friend'}
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Widgets: Top-5 Today + Last 3 Matches */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top-5 Today */}
        <div className="rounded-3xl border border-white/10 bg-[#12161f] p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-black text-white">
                Топ-5 игроков дня ({MODE_CONFIG[mode].label})
              </h2>
              <p className="text-xs text-zinc-500">Наибольший прирост Elo за сегодня</p>
            </div>
            <Link
              href="/leaderboard"
              className="text-xs font-bold text-[#ff5500] hover:underline"
            >
              Весь лидерборд →
            </Link>
          </div>

          {topToday.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-500">
              Сегодня ещё не сыграно рейтинговых матчей в {MODE_CONFIG[mode].label}. Станьте первым!
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              {topToday.map((p) => (
                <Link
                  key={p.userId}
                  href={`/profile/${p.userId}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/6 bg-[#0b0d12] px-4 py-2.5 hover:border-white/15 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 text-center font-mono text-xs font-black text-zinc-500">
                      #{p.rank}
                    </span>
                    <LevelBadge elo={p.elo} size="sm" showProgress={false} />
                    <span className="truncate text-sm font-bold text-white">{p.username}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-xs font-semibold text-zinc-400">
                      {p.elo} Elo
                    </span>
                    {p.gainedToday !== undefined && (
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-xs font-black ${
                          p.gainedToday >= 0
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {p.gainedToday >= 0 ? `+${p.gainedToday}` : p.gainedToday}
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Recent 3 Matches */}
        <div className="rounded-3xl border border-white/10 bg-[#12161f] p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-black text-white">Последние 3 матча</h2>
              <p className="text-xs text-zinc-500">История ваших недавних дуэлей</p>
            </div>
            <Link href="/profile" className="text-xs font-bold text-[#ff5500] hover:underline">
              Вся история →
            </Link>
          </div>

          {recentMatches.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-500">
              Вы ещё не сыграли ни одного матча. Запустите тренировку с ботом или Ranked 1v1!
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              {recentMatches.map((m) => {
                const isP1 = m.players.p1.id === me.user.id;
                const won = (isP1 && m.winnerSeat === 'p1') || (!isP1 && m.winnerSeat === 'p2');
                const opp = isP1 ? m.players.p2 : m.players.p1;
                const myScore = isP1 ? m.scoreP1 : m.scoreP2;
                const oppScore = isP1 ? m.scoreP2 : m.scoreP1;
                const delta = isP1 ? m.eloDeltaP1 : m.eloDeltaP2;

                return (
                  <Link
                    key={m.id}
                    href="/profile"
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/6 bg-[#0b0d12] px-4 py-2.5 hover:border-white/15 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-11 shrink-0 rounded-lg py-1 text-center text-[11px] font-black uppercase ${
                          won
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {won ? 'WIN' : 'LOSS'}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-white">vs {opp.username}</div>
                        <div className="text-[11px] text-zinc-500">
                          {MODE_CONFIG[m.mode].label} ·{' '}
                          {m.kind === 'ranked' ? 'Ranked' : m.kind === 'bot' ? `Bot Lvl ${m.botLevel}` : 'Private'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-black text-white">
                        {myScore}:{oppScore}
                      </span>
                      {m.kind === 'ranked' && (
                        <span
                          className={`font-mono text-xs font-black ${
                            delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {delta >= 0 ? `+${delta}` : delta}
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {roomModalOpen && (
        <PrivateRoomModal mode={mode} onClose={() => setRoomModalOpen(false)} />
      )}
    </div>
  );
}
