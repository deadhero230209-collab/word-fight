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
import { HowToPlayModal } from '@/components/HowToPlayModal';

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

const REASON_TAG: Record<MatchSummaryDto['reason'], string> = {
  score: 'по очкам',
  hp: 'KO по HP',
  forfeit: 'сдача',
  disconnect: 'обрыв',
};

export default function LobbyPage() {
  const ready = useGameStore((s) => s.ready);
  const me = useGameStore((s) => s.me);
  const token = useGameStore((s) => s.token);
  const mode = useGameStore((s) => s.mode);
  const setMode = useGameStore((s) => s.setMode);
  const connected = useGameStore((s) => s.connected);
  const lobbyStats = useGameStore((s) => s.lobbyStats);
  const queue = useGameStore((s) => s.queue);
  const activeMatch = useGameStore((s) => s.activeMatch);
  const hostedRoom = useGameStore((s) => s.hostedRoom);
  const joinQueue = useGameStore((s) => s.joinQueue);
  const leaveQueue = useGameStore((s) => s.leaveQueue);
  const startBot = useGameStore((s) => s.startBot);

  const [botLevel, setBotLevel] = useState(4);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [topToday, setTopToday] = useState<LeaderboardEntryDto[]>([]);
  const [recentMatches, setRecentMatches] = useState<MatchSummaryDto[]>([]);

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
        <div className="h-32 animate-pulse rounded-3xl bg-white/5" />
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

  const cfg = MODE_CONFIG[mode];
  const rating = me.ratings[mode];
  const levelInfo = getLevelInfo(rating.elo);
  const botMeta = BOT_DESCRIPTIONS[botLevel];
  const botTargetElo = botElo(botLevel);
  const totalInQueue = lobbyStats.queue.common + lobbyStats.queue.all_include;
  const waitingSec = Math.floor(queue.waitingMs / 1000);
  const showQueueFallback = queue.inQueue && waitingSec >= 20;

  return (
    <div className="space-y-5 animate-pop-in">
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

      {/* Active hosted room banner */}
      {hostedRoom && !activeMatch && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-500/35 bg-orange-500/12 px-5 py-3.5">
          <div className="text-sm font-bold text-orange-100">
            Ваша приватная комната <code className="font-mono text-white">{hostedRoom.code}</code> ждёт друга
          </div>
          <Link
            href={`/room/${hostedRoom.code}`}
            className="rounded-xl bg-[#ff5500] px-4 py-2 text-xs font-black uppercase tracking-wider text-white hover:brightness-110"
          >
            Открыть комнату →
          </Link>
        </div>
      )}

      {/* Focused Division Hero Card (clean, no RAM clutter, no 390px overflow, secondary Hardcore toggle) */}
      <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#ff5500]/14 via-[#141925] to-[#12161f] p-5 sm:p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Live Online & Queue Pill */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Онлайн: {Math.max(1, lobbyStats.online)}
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-zinc-300">
              В поиске: {totalInQueue}
            </span>
            {lobbyStats.inMatch > 0 && (
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-zinc-400">
                В матчах: {lobbyStats.inMatch}
              </span>
            )}
          </div>

          {/* Compact Division Switcher (keeps Common primary, All-Include 1 tap away) */}
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-white/10 bg-[#0b0d12] p-1">
              {MODES.map((m: GameMode) => (
                <button
                  key={m}
                  type="button"
                  disabled={queue.inQueue && mode !== m}
                  onClick={() => !queue.inQueue && setMode(m)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 ${
                    mode === m ? 'bg-[#ff5500] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {m === 'common' ? 'Стандарт' : 'Хардкор'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              Как играть?
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                {cfg.label}
              </h1>
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                  mode === 'common'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-orange-500/20 text-orange-300'
                }`}
              >
                {cfg.subtitle}
              </span>
              {rating.calibrationLeft > 0 && (
                <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-300">
                  Калибровка: {rating.calibrationLeft}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm text-zinc-400">{cfg.description}</p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 rounded-2xl border border-white/10 bg-[#0b0d12]/70 px-4 py-3 shrink-0">
            <div className="sm:text-right">
              <div className="text-2xl font-black tabular-nums leading-none text-white">
                {rating.elo} <span className="text-xs font-bold text-zinc-400">Elo</span>
              </div>
              <div className="mt-1 text-xs font-semibold text-zinc-400">
                Lvl {levelInfo.level} · {levelInfo.title} ·{' '}
                <span className="text-emerald-400">{rating.wins}W</span>/
                <span className="text-rose-400">{rating.losses}L</span>
              </div>
            </div>
            <LevelBadge elo={rating.elo} size="md" />
          </div>
        </div>
      </section>

      {/* Three Action Modes — consistent Russian copy */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* 1. Ranked */}
        <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-[#12161f] p-5 sm:p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-[#ff5500]/15 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-[#ff5500]">
                Рейтинг 1v1
              </span>
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                title="Как считается рейтинг Elo"
                className="flex h-6 w-6 items-center justify-center rounded-full border border-white/12 text-xs font-bold text-zinc-400 hover:border-white/30 hover:text-white cursor-pointer"
              >
                ?
              </button>
            </div>
            <h2 className="mt-3 text-xl font-black text-white">Рейтинговая дуэль</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              Матч 1v1 против живого соперника с пересчётом Elo и повышением уровня (1–10).
              {lobbyStats.queue[mode] > 0 && !queue.inQueue && (
                <span className="mt-1 block font-semibold text-emerald-300">
                  Сейчас в поиске ({cfg.label}): {lobbyStats.queue[mode]}
                </span>
              )}
            </p>
          </div>

          <div className="mt-5">
            {queue.inQueue ? (
              <div className="space-y-3 rounded-2xl border border-orange-500/35 bg-orange-500/10 p-4">
                <div className="flex items-center justify-between text-xs font-bold text-orange-200">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ff5500] animate-ping" />
                    Поиск соперника...
                  </span>
                  <span className="font-mono">{waitingSec}с</span>
                </div>
                <div className="flex justify-between text-[11px] text-zinc-300">
                  <span>Режим: {MODE_CONFIG[queue.mode ?? mode].label}</span>
                  <span>В очереди: {queue.playersInQueue}</span>
                </div>

                {showQueueFallback && (
                  <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-2">
                    <p className="text-[11px] text-zinc-300">
                      Пока мало игроков в поиске — можно размяться с ботом или позвать друга:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          leaveQueue();
                          startBot(botLevel, mode);
                        }}
                        className="rounded-lg bg-sky-500/25 px-2.5 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-sky-500/35 cursor-pointer"
                      >
                        Размяться с ботом
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          leaveQueue();
                          setRoomModalOpen(true);
                        }}
                        className="rounded-lg bg-emerald-500/25 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/35 cursor-pointer"
                      >
                        Позвать друга
                      </button>
                    </div>
                  </div>
                )}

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
                Рейтинговый матч
              </button>
            )}
          </div>
        </div>

        {/* 2. Train vs Bot */}
        <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-[#12161f] p-5 sm:p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-sky-300">
                Тренировка
              </span>
              <span className="text-xs font-semibold text-zinc-500">Без влияния на Elo</span>
            </div>
            <h2 className="mt-3 text-xl font-black text-white">Игра против бота</h2>

            <div className="mt-4 rounded-2xl border border-white/8 bg-[#0b0d12] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <LevelBadge elo={botTargetElo} size="sm" showProgress={false} />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-black text-white">
                      Ур. {botLevel} · {botMeta.name}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {botMeta.vocab} · {botMeta.wpm}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold text-zinc-400">
                  ~{botTargetElo}
                </span>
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
              Играть против бота (Ур. {botLevel})
            </button>
          </div>
        </div>

        {/* 3. Play with Friend */}
        <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-[#12161f] p-5 sm:p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-emerald-300">
                Приватный матч
              </span>
              <span className="text-xs font-semibold text-zinc-500">По ссылке</span>
            </div>
            <h2 className="mt-3 text-xl font-black text-white">Играть с другом</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              Создайте комнату с кастомным таймером, HP, стартовой длиной и словарём — или войдите
              по коду приглашения.
            </p>
          </div>

          <div className="mt-5">
            <button
              type="button"
              disabled={!connected || Boolean(activeMatch)}
              onClick={() => setRoomModalOpen(true)}
              className="w-full rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-5 py-4 text-sm font-black uppercase tracking-wider text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-40 transition-all cursor-pointer"
            >
              {hostedRoom ? `Комната (${hostedRoom.code})` : 'Играть с другом'}
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Widgets: Top-5 Today + Last 3 Matches */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-white/10 bg-[#12161f] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-white">Топ-5 игроков дня ({cfg.label})</h2>
              <p className="text-xs text-zinc-500">Наибольший прирост Elo за сегодня</p>
            </div>
            <Link href="/leaderboard" className="shrink-0 text-xs font-bold text-[#ff5500] hover:underline">
              Лидерборд →
            </Link>
          </div>

          {topToday.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-500">
              Сегодня ещё не сыграно рейтинговых матчей в {cfg.label}. Станьте первым!
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              {topToday.map((p) => (
                <Link
                  key={p.userId}
                  href={`/profile/${p.userId}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/6 bg-[#0b0d12] px-3.5 py-2.5 hover:border-white/15 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 text-center font-mono text-xs font-black text-zinc-500">
                      #{p.rank}
                    </span>
                    <LevelBadge elo={p.elo} size="sm" showProgress={false} />
                    <span className="truncate text-sm font-bold text-white">{p.username}</span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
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

        <div className="rounded-3xl border border-white/10 bg-[#12161f] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-white">Последние 3 матча</h2>
              <p className="text-xs text-zinc-500">История ваших недавних дуэлей</p>
            </div>
            <Link href="/profile" className="shrink-0 text-xs font-bold text-[#ff5500] hover:underline">
              Вся история →
            </Link>
          </div>

          {recentMatches.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-500">
              Вы ещё не сыграли ни одного матча. Запустите тренировку с ботом или рейтинговый матч!
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              {recentMatches.map((m) => {
                const isP1 = m.players.p1.id === me.user.id;
                const won = (isP1 && m.winnerSeat === 'p1') || (!isP1 && m.winnerSeat === 'p2');
                const opp = isP1 ? m.players.p2 : m.players.p1;
                const myScore = isP1 ? m.scoreP1 : m.scoreP2;
                const oppScore = isP1 ? m.scoreP2 : m.scoreP1;
                const myHp = isP1 ? m.hpP1 : m.hpP2;
                const oppHp = isP1 ? m.hpP2 : m.hpP1;
                const delta = isP1 ? m.eloDeltaP1 : m.eloDeltaP2;

                return (
                  <Link
                    key={m.id}
                    href="/profile"
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/6 bg-[#0b0d12] px-3.5 py-2.5 hover:border-white/15 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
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
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                          <span>{MODE_CONFIG[m.mode].label}</span>
                          <span>·</span>
                          <span className={m.reason === 'hp' ? 'text-rose-300 font-semibold' : ''}>
                            {REASON_TAG[m.reason]}
                          </span>
                          {m.reason === 'hp' && (
                            <span className="text-rose-400/90">
                              (♥{myHp}:{oppHp})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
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
      {rulesOpen && <HowToPlayModal onClose={() => setRulesOpen(false)} />}
    </div>
  );
}
