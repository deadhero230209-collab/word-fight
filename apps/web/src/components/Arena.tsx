'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatConstraint,
  MODE_CONFIG,
  pluralLettersGen,
  pluralLettersNom,
  REJECT_MESSAGES,
  type PlayerInfo,
  type Seat,
} from '@wordfight/shared';
import { useGameStore, type ActiveMatchState } from '@/store/useGameStore';
import { sfx } from '@/lib/sound';
import { LevelBadge, PlayerAvatar } from './LevelBadge';

function HpPips({ hp, max }: { hp: number; max: number }) {
  return (
    <div className="flex items-center gap-1" title={`Жизни: ${hp}/${max}`}>
      {Array.from({ length: max }).map((_, i) => {
        const alive = i < hp;
        return (
          <span
            key={i}
            className={`h-2.5 flex-1 min-w-3 max-w-6 rounded-full transition-all duration-300 ${
              alive
                ? 'bg-gradient-to-r from-rose-500 to-pink-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]'
                : 'bg-white/10'
            }`}
          />
        );
      })}
    </div>
  );
}

function PlayerCard({
  player,
  score,
  targetScore,
  hp,
  maxHp,
  isYou,
  submitted,
  disconnected,
  align,
}: {
  player: PlayerInfo;
  score: number;
  targetScore: number;
  hp: number;
  maxHp: number;
  isYou: boolean;
  submitted: boolean;
  disconnected?: boolean;
  align: 'left' | 'right';
}) {
  const right = align === 'right';
  return (
    <div
      className={`flex items-center gap-2.5 sm:gap-3 rounded-2xl border p-3 sm:p-3.5 transition-all ${
        submitted
          ? 'border-emerald-500/45 bg-emerald-500/[0.08]'
          : isYou
            ? 'border-orange-500/25 bg-[#12161f]'
            : 'border-white/10 bg-[#12161f]'
      } ${right ? 'flex-row-reverse text-right' : ''}`}
    >
      {/* Clean side-by-side avatar & level badge (never overlapping initials on narrow screens) */}
      <div className="flex items-center gap-1.5 shrink-0">
        <PlayerAvatar username={player.username} isBot={player.isBot} size="md" />
        <LevelBadge elo={player.elo} size="sm" showProgress={false} />
      </div>

      <div className="min-w-0 flex-1">
        <div className={`flex items-center gap-1.5 ${right ? 'justify-end' : ''}`}>
          <span className="truncate text-sm font-extrabold text-white">{player.username}</span>
          {isYou && (
            <span className="shrink-0 rounded bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-black uppercase text-orange-300">
              ВЫ
            </span>
          )}
          {player.isBot && (
            <span className="shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-black uppercase text-sky-300">
              УР. {player.botLevel}
            </span>
          )}
        </div>
        <div className="mt-0.5 text-xs font-semibold text-zinc-400">
          {player.elo} Elo
          {disconnected && (
            <span className="ml-2 text-amber-400 animate-pulse">● Переподключение...</span>
          )}
        </div>
        <div className="mt-2">
          <HpPips hp={hp} max={maxHp} />
        </div>
      </div>

      <div className="shrink-0 px-1.5 sm:px-2 text-center">
        <div className="text-2xl sm:text-3xl font-black leading-none tabular-nums text-white">{score}</div>
        <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
          / {targetScore}
        </div>
      </div>
    </div>
  );
}

export function Arena({ match }: { match: ActiveMatchState }) {
  const sendTyping = useGameStore((s) => s.sendTyping);
  const submitWord = useGameStore((s) => s.submitWord);
  const leaveMatch = useGameStore((s) => s.leaveMatch);

  const [value, setValue] = useState('');
  const [pasteNotice, setPasteNotice] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const inputRef = useRef<HTMLInputElement>(null);
  const timingsRef = useRef<number[]>([]);
  const lastKeyTsRef = useRef<number | null>(null);
  const lastTickSecRef = useRef<number | null>(null);

  const { found, phase, round } = match;
  const mySeat: Seat = found.youAre;
  const oppSeat: Seat = mySeat === 'p1' ? 'p2' : 'p1';
  const mySubmitted = match.submitted[mySeat];
  const oppSubmitted = match.submitted[oppSeat];
  const myScore = mySeat === 'p1' ? match.scoreP1 : match.scoreP2;
  const oppScore = oppSeat === 'p1' ? match.scoreP1 : match.scoreP2;
  const myHp = mySeat === 'p1' ? match.hpP1 : match.hpP2;
  const oppHp = oppSeat === 'p1' ? match.hpP1 : match.hpP2;

  const targetLen = round?.targetLength ?? found.settings.startLength;
  const constraint = round?.constraint ?? null;
  const inputEditable = phase === 'round' && !mySubmitted;

  // Guaranteed autofocus on every round start + reset timings
  useEffect(() => {
    setValue('');
    timingsRef.current = [];
    lastKeyTsRef.current = null;
    lastTickSecRef.current = null;
  }, [round?.round]);

  useEffect(() => {
    if (!inputEditable) return;
    const focusNow = () => {
      const el = inputRef.current;
      if (el && document.activeElement !== el) {
        el.focus({ preventScroll: true });
      }
    };
    focusNow();
    const raf = requestAnimationFrame(focusNow);
    const t = setTimeout(focusNow, 65);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [round?.round, phase, mySubmitted, inputEditable]);

  // Smooth 60fps clock during countdown and active round
  useEffect(() => {
    if (phase !== 'round' && phase !== 'countdown') return;
    let raf = 0;
    const loop = () => {
      setNow(Date.now());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const remainingMs = useMemo(() => {
    if (phase === 'countdown') return Math.max(0, match.countdownEndsAt - now);
    if (phase === 'round' && round) {
      return Math.max(0, round.durationMs - (now - match.roundStartedAt));
    }
    return 0;
  }, [phase, match.countdownEndsAt, match.roundStartedAt, round, now]);

  const progress = useMemo(() => {
    if (phase !== 'round' || !round) return 1;
    return Math.min(1, Math.max(0, remainingMs / Math.max(1, round.durationMs)));
  }, [phase, round, remainingMs]);

  useEffect(() => {
    if (phase !== 'round' || mySubmitted) return;
    const sec = Math.ceil(remainingMs / 1000);
    if (sec >= 1 && sec <= 3 && sec !== lastTickSecRef.current) {
      lastTickSecRef.current = sec;
      sfx.tick(sec === 1);
    }
  }, [phase, mySubmitted, remainingMs]);

  // Typing anywhere on desktop automatically focuses input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!inputEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        document.activeElement !== inputRef.current &&
        (/^[a-zA-Z]$/.test(e.key) || e.key === 'Backspace')
      ) {
        inputRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inputEditable]);

  const flagPaste = useCallback(() => {
    sfx.reject();
    setPasteNotice(true);
    setTimeout(() => setPasteNotice(false), 1800);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!inputEditable) return;
    const cleaned = e.target.value.toLowerCase().replace(/[^a-z]/g, '').slice(0, targetLen);
    const added = cleaned.length - value.length;
    if (added >= 3) {
      flagPaste();
      return;
    }
    if (added > 0) {
      const ts = performance.now();
      if (lastKeyTsRef.current !== null) {
        const dt = Math.round(ts - lastKeyTsRef.current);
        if (added === 1) {
          timingsRef.current.push(dt);
        } else {
          timingsRef.current.push(
            Math.max(35, Math.round(dt * 0.45)),
            Math.max(35, Math.round(dt * 0.55)),
          );
        }
      } else if (added === 2) {
        timingsRef.current.push(85);
      }
      lastKeyTsRef.current = ts;
      sfx.key();
    } else if (cleaned.length === 0) {
      timingsRef.current = [];
      lastKeyTsRef.current = null;
    }
    setValue(cleaned);
    sendTyping(cleaned.length);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputEditable) return;
    if (!value.trim()) return;
    submitWord(value, [...timingsRef.current]);
  };

  const myAcceptedThisRound =
    match.lastAccept && match.lastAccept.payload.by === mySeat && mySubmitted
      ? match.lastAccept.payload
      : null;

  const urgent = phase === 'round' && remainingMs <= 4000 && !mySubmitted;
  const timerColor = urgent
    ? '#ef4444'
    : progress < 0.45
      ? '#f59e0b'
      : round?.suddenDeath
        ? '#ff5500'
        : '#10b981';

  const tileClass =
    targetLen <= 8
      ? 'h-13 w-11 sm:h-16 sm:w-14 text-2xl sm:text-3xl'
      : targetLen <= 12
        ? 'h-11 w-9 sm:h-14 sm:w-11 text-xl sm:text-2xl'
        : targetLen <= 16
          ? 'h-10 w-7 sm:h-12 sm:w-9 text-base sm:text-xl'
          : 'h-9 w-6 sm:h-11 sm:w-7 text-sm sm:text-lg';

  const ringRadius = 42;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - progress);

  const countdownSec = Math.max(1, Math.ceil(remainingMs / 1000));
  const recentWords = useMemo(() => [...match.words].reverse(), [match.words]);

  return (
    <div className="mx-auto max-w-4xl space-y-4 sm:space-y-5 animate-pop-in">
      {/* Top HUD */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[1fr_auto_1fr] md:items-center">
        <PlayerCard
          player={found.you}
          score={myScore}
          targetScore={found.settings.targetScore}
          hp={myHp}
          maxHp={found.settings.hp}
          isYou
          submitted={mySubmitted}
          align="left"
        />

        <div className="flex flex-row md:flex-col items-center justify-between md:justify-center gap-2 rounded-2xl border border-white/8 bg-[#12161f]/80 px-4 py-2 text-center">
          <div className="flex items-center gap-2 md:flex-col md:gap-0.5">
            <span className="text-[11px] font-black uppercase tracking-widest text-[#ff5500]">
              {MODE_CONFIG[found.mode].label}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              {found.kind === 'ranked' ? 'Рейтинг 1v1' : found.kind === 'bot' ? 'Тренировка' : 'Приватный'}
              {round ? ` · R${round.round}` : ''}
            </span>
          </div>

          {!confirmLeave ? (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-zinc-400 hover:border-rose-500/40 hover:text-rose-300 transition-colors cursor-pointer"
            >
              Сдаться
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={leaveMatch}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                Точно?
              </button>
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="rounded-lg bg-white/10 px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/15 cursor-pointer"
              >
                Нет
              </button>
            </div>
          )}
        </div>

        <PlayerCard
          player={found.opponent}
          score={oppScore}
          targetScore={found.settings.targetScore}
          hp={oppHp}
          maxHp={found.settings.hp}
          isYou={false}
          submitted={oppSubmitted}
          disconnected={!match.opponentConnected}
          align="right"
        />
      </div>

      {/* Center Stage */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#12161f] p-5 sm:p-8 shadow-2xl shadow-black/50">
        {/* Top linear progress bar */}
        <div className="absolute inset-x-0 top-0 h-1.5 bg-white/5">
          <div
            className="h-full transition-[background-color] duration-200"
            style={{
              width: `${(phase === 'round' ? progress : 0) * 100}%`,
              backgroundColor: timerColor,
              boxShadow: `0 0 12px ${timerColor}`,
            }}
          />
        </div>

        {phase === 'countdown' ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="text-xs font-black uppercase tracking-[0.25em] text-zinc-400">
              Матч начинается
            </div>
            <div className="mt-4 flex h-28 w-28 items-center justify-center rounded-full border-4 border-[#ff5500]/50 bg-[#ff5500]/10 text-6xl font-black text-white shadow-[0_0_40px_rgba(255,85,0,0.3)] animate-pulse">
              {countdownSec}
            </div>
            <p className="mt-5 text-sm text-zinc-400">
              Старт с{' '}
              <span className="font-bold text-white">{pluralLettersGen(found.settings.startLength)}</span> · до{' '}
              <span className="font-bold text-white">{found.settings.targetScore} очков</span> или{' '}
              <span className="font-bold text-white">{found.settings.hp} HP</span>
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            {round?.suddenDeath && (
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-500/40 bg-orange-500/15 px-4 py-1 text-xs font-black uppercase tracking-widest text-orange-300 animate-pulse">
                ⚡ SUDDEN DEATH · 8 СЕК · СЛУЧАЙНАЯ ДЛИНА
              </div>
            )}

            {/* Circular Timer + Target Length + Round Constraint */}
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
              <div className="relative flex h-22 w-22 sm:h-24 sm:w-24 items-center justify-center shrink-0">
                <svg width="96" height="96" viewBox="0 0 96 96" className="-rotate-90 h-full w-full">
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke={timerColor}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={phase === 'round' ? ringOffset : ringCirc}
                    style={{ filter: `drop-shadow(0 0 6px ${timerColor}88)` }}
                  />
                </svg>
                <div className="absolute text-center">
                  <div
                    className={`text-xl sm:text-2xl font-black tabular-nums ${
                      urgent ? 'text-rose-400' : 'text-white'
                    }`}
                  >
                    {phase === 'round' ? (remainingMs / 1000).toFixed(1) : '—'}
                  </div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    сек
                  </div>
                </div>
              </div>

              <div className="text-center sm:text-left">
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-400">
                  Раунд {round?.round ?? 1} · Целевая длина
                </div>
                <div className="mt-1 text-3xl sm:text-5xl font-black tracking-tight uppercase text-white">
                  {pluralLettersNom(targetLen)}
                </div>

                {/* Round Constraint Pill (breaks memorized word chains) */}
                {constraint && (
                  <div className="mt-2.5 flex justify-center sm:justify-start">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs sm:text-sm font-black tracking-wide ${
                        constraint.kind === 'forbid'
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                          : constraint.kind === 'starts_with'
                            ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                            : 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                      }`}
                    >
                      <span>{constraint.kind === 'forbid' ? '🚫' : '🎯'}</span>
                      <span>{formatConstraint(constraint)}</span>
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Letter Tiles + Persistent Input (readOnly during intermission preserves focus & mobile keyboard!) */}
            <form onSubmit={handleSubmit} className="mt-6 sm:mt-8 w-full flex flex-col items-center">
              <div
                key={match.lastReject?.id ?? match.lastAccept?.id ?? round?.round ?? 0}
                onClick={() => inputRef.current?.focus({ preventScroll: true })}
                className={`flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 cursor-text select-none ${
                  match.lastReject && !mySubmitted ? 'animate-shake' : ''
                } ${myAcceptedThisRound ? 'animate-flash-accept' : ''}`}
              >
                {Array.from({ length: targetLen }).map((_, i) => {
                  const char = myAcceptedThisRound
                    ? myAcceptedThisRound.word[i]
                    : value[i] ?? '';
                  const isActive = inputEditable && i === value.length;
                  const isFilled = Boolean(char);
                  const ghostStart =
                    !isFilled &&
                    i === 0 &&
                    constraint?.kind === 'starts_with' &&
                    phase === 'round'
                      ? constraint.letter
                      : '';

                  let boxStyle = 'border-white/12 bg-[#0b0d12] text-zinc-500';
                  if (myAcceptedThisRound) {
                    boxStyle =
                      'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.25)]';
                  } else if (match.lastReject && !mySubmitted && isFilled) {
                    boxStyle = 'border-rose-500/70 bg-rose-500/15 text-rose-200';
                  } else if (isFilled) {
                    boxStyle = 'border-white/35 bg-[#1a2130] text-white animate-tile-pop';
                  } else if (isActive) {
                    boxStyle =
                      'border-[#ff5500] bg-[#161c28] text-white ring-2 ring-[#ff5500]/30';
                  }

                  return (
                    <div
                      key={i}
                      className={`${tileClass} flex items-center justify-center rounded-xl border-2 font-black uppercase transition-colors ${boxStyle}`}
                    >
                      {char || (ghostStart ? <span className="text-amber-400/35">{ghostStart}</span> : '')}
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex w-full max-w-md items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  inputMode="text"
                  enterKeyHint="send"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  readOnly={!inputEditable}
                  value={value}
                  onChange={handleChange}
                  onPaste={(e) => {
                    e.preventDefault();
                    flagPaste();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    flagPaste();
                  }}
                  onBeforeInput={(e) => {
                    const native = e.nativeEvent as InputEvent;
                    if (
                      native.inputType === 'insertFromPaste' ||
                      native.inputType === 'insertFromDrop'
                    ) {
                      e.preventDefault();
                      flagPaste();
                    }
                  }}
                  placeholder={
                    mySubmitted
                      ? 'Слово принято — ждём соперника...'
                      : phase === 'round'
                        ? `Английское слово (${pluralLettersNom(targetLen)}) и Enter`
                        : 'Готовим следующий раунд...'
                  }
                  className={`w-full rounded-xl border border-white/12 bg-[#0b0d12] px-4 py-3 text-center font-mono text-base font-bold tracking-widest uppercase text-white placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-zinc-500 focus:border-[#ff5500] focus:outline-none ${
                    !inputEditable ? 'opacity-55' : ''
                  }`}
                />
                <button
                  type="submit"
                  disabled={!inputEditable || value.length !== targetLen}
                  className="shrink-0 rounded-xl bg-[#ff5500] px-5 py-3 text-sm font-black uppercase tracking-wider text-white shadow-lg shadow-orange-600/25 hover:brightness-110 disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  ↵
                </button>
              </div>

              {/* Feedback slot */}
              <div className="mt-3 flex min-h-8 items-center justify-center text-center">
                {pasteNotice ? (
                  <span className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-300">
                    Вставка текста отключена (античит)
                  </span>
                ) : match.lastReject && !mySubmitted ? (
                  <span className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-300">
                    ✕{' '}
                    {match.lastReject.reason === 'CONSTRAINT_FAILED' && constraint
                      ? `Условие раунда: ${formatConstraint(constraint)}`
                      : REJECT_MESSAGES[match.lastReject.reason]}
                    {match.lastReject.word ? ` («${match.lastReject.word}»)` : ''}
                  </span>
                ) : myAcceptedThisRound ? (
                  <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1 text-xs font-bold text-emerald-300">
                    ✓ «{myAcceptedThisRound.word}» принято за{' '}
                    {(myAcceptedThisRound.responseMs / 1000).toFixed(2)}с
                    {myAcceptedThisRound.scored ? ' · +1 ОЧКО!' : ' · HP сохранено'}
                  </span>
                ) : phase === 'intermission' && match.lastRoundResult ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
                    {match.lastRoundResult.winner === mySeat ? (
                      <span className="rounded-lg bg-emerald-500/20 px-3 py-1 text-emerald-300">
                        Вы выиграли раунд! («{match.lastRoundResult.word}»)
                      </span>
                    ) : match.lastRoundResult.winner === oppSeat ? (
                      <span className="rounded-lg bg-amber-500/20 px-3 py-1 text-amber-200">
                        {found.opponent.username} быстрее: «{match.lastRoundResult.word}»
                      </span>
                    ) : (
                      <span className="rounded-lg bg-rose-500/20 px-3 py-1 text-rose-300">
                        Никто не успел — оба теряют по 1 HP
                      </span>
                    )}
                    {match.lastRoundResult.hpLost.includes(mySeat) && (
                      <span className="rounded-lg bg-rose-500/25 px-2.5 py-1 text-rose-200">
                        −1 HP вам
                      </span>
                    )}
                    {match.lastRoundResult.hpLost.includes(oppSeat) && (
                      <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-emerald-200">
                        −1 HP сопернику
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-zinc-500">
                    Без повторов и наращивания окончаний (-s / -es / -ed / -ing)
                  </span>
                )}
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Bottom Zone */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[280px_1fr]">
        <div className="rounded-2xl border border-white/8 bg-[#12161f] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Активность соперника
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="truncate text-sm font-bold text-zinc-200">
              {found.opponent.username}
            </span>
            {oppSubmitted ? (
              <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-300">
                Сдал слово ✓
              </span>
            ) : phase === 'round' ? (
              <span className="text-xs text-zinc-400">
                {match.opponentTyping > 0 ? 'печатает...' : 'думает...'}
              </span>
            ) : (
              <span className="text-xs text-zinc-500">ожидание</span>
            )}
          </div>
          {phase === 'round' && !oppSubmitted && (
            <div className="mt-3 flex flex-wrap gap-1">
              {Array.from({ length: targetLen }).map((_, i) => (
                <span
                  key={i}
                  className={`h-2.5 w-2.5 rounded-full transition-all duration-150 ${
                    i < match.opponentTyping
                      ? 'bg-[#ff5500] shadow-[0_0_8px_rgba(255,85,0,0.7)] scale-110'
                      : 'bg-white/12'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#12161f] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Использованные слова ({match.words.length})
            </span>
            <span className="text-[11px] text-zinc-500">новые слева</span>
          </div>
          {recentWords.length === 0 ? (
            <p className="mt-2.5 text-xs text-zinc-500">
              Пока не сыграно ни одного слова. Повторы в рамках матча запрещены.
            </p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
              {recentWords.map((w, idx) => {
                const mine = w.by === mySeat;
                return (
                  <span
                    key={`${w.round}-${w.word}-${idx}`}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      mine
                        ? 'border-orange-500/35 bg-orange-500/10 text-orange-100'
                        : 'border-sky-500/30 bg-sky-500/10 text-sky-100'
                    }`}
                  >
                    <span className="font-mono font-bold">{w.word}</span>
                    <span className="text-[10px] opacity-65">
                      {(w.responseMs / 1000).toFixed(1)}s
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
