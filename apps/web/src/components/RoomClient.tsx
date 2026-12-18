'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MODE_CONFIG, pluralLettersGen, type RoomInfoDto } from '@wordfight/shared';
import { api } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';
import { GuestGate } from './GuestGate';
import { PrivateRoomModal } from './PrivateRoomModal';

function formatTtl(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function RoomClient({ code }: { code: string }) {
  const router = useRouter();
  const ready = useGameStore((s) => s.ready);
  const me = useGameStore((s) => s.me);
  const mode = useGameStore((s) => s.mode);
  const connected = useGameStore((s) => s.connected);
  const joinRoom = useGameStore((s) => s.joinRoom);
  const leaveRoom = useGameStore((s) => s.leaveRoom);

  const [info, setInfo] = useState<RoomInfoDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (!code) return;
    let alive = true;
    setLoading(true);
    setErr(null);
    api
      .room(code)
      .then((r) => alive && setInfo(r))
      .catch((e) => alive && setErr(e instanceof Error ? e.message : 'Комната не найдена'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [code]);

  // Live TTL countdown while room is open
  useEffect(() => {
    if (!info) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [info]);

  if (!ready || loading) {
    return <div className="mx-auto max-w-md h-64 animate-pulse rounded-3xl bg-white/5" />;
  }

  // Room not found / expired / already closed
  if (err && !info) {
    return (
      <div className="mx-auto max-w-md py-12 text-center animate-pop-in">
        <div className="rounded-3xl border border-rose-500/30 bg-[#12161f] p-7 shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-xl">
            🔒
          </div>
          <h1 className="mt-4 text-xl font-black text-white">Комната {code} недоступна</h1>
          <p className="mt-2 text-sm text-zinc-400">{err}</p>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            {me && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="w-full sm:w-auto rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] px-5 py-3 text-sm font-black uppercase tracking-wider text-white hover:brightness-110 cursor-pointer"
              >
                Создать новую комнату
              </button>
            )}
            <Link
              href="/"
              className="w-full sm:w-auto rounded-xl border border-white/12 bg-white/5 px-5 py-3 text-sm font-bold text-white hover:bg-white/10"
            >
              Вернуться в лобби
            </Link>
          </div>
        </div>
        {createOpen && <PrivateRoomModal mode={mode} onClose={() => setCreateOpen(false)} />}
      </div>
    );
  }

  if (!me) {
    return (
      <GuestGate
        title={`Приглашение в комнату ${code}`}
        subtitle={
          info
            ? `${info.host} вызывает вас на дуэль 1v1 (${MODE_CONFIG[info.mode].label}). Введите ник, чтобы принять вызов.`
            : 'Введите никнейм, чтобы войти в комнату.'
        }
        cta="Войти и перейти к матчу"
      />
    );
  }

  const isHost = info?.hostId === me.user.id;
  const inviteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/room/${code}` : '';
  const ttlMs = info ? Math.max(0, new Date(info.expiresAt).getTime() - now) : 0;

  const copyLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const shareLink = async () => {
    if (!inviteUrl || typeof navigator === 'undefined' || !navigator.share) {
      await copyLink();
      return;
    }
    try {
      await navigator.share({
        title: `Word Fight · дуэль 1v1 от ${me.user.username}`,
        text: `Заходи в Word Fight — сыграем дуэль 1v1 по английским словам!`,
        url: inviteUrl,
      });
    } catch {
      // user cancelled share
    }
  };

  const accept = async () => {
    setJoining(true);
    setErr(null);
    const res = await joinRoom(code);
    setJoining(false);
    if (!res.ok) setErr(res.error ?? 'Не удалось войти');
  };

  const cancelRoom = () => {
    leaveRoom();
    router.push('/');
  };

  return (
    <div className="mx-auto max-w-md py-8 sm:py-10 animate-pop-in">
      <div className="rounded-3xl border border-white/12 bg-[#12161f] p-6 sm:p-7 shadow-2xl">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-black uppercase tracking-widest text-emerald-300">
            <span>Приватная комната · {code}</span>
          </div>

          {isHost ? (
            <>
              <h1 className="mt-3 text-2xl font-black text-white">Ожидание соперника</h1>
              <p className="mt-1 text-xs text-zinc-400">
                Отправьте ссылку другу — матч запустится сразу, как он нажмёт «Принять вызов»
              </p>
            </>
          ) : (
            <>
              <h1 className="mt-3 text-2xl font-black text-white">
                Вызов от <span className="text-[#ff5500]">{info?.host}</span>
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Дивизион:{' '}
                <strong className="text-white">
                  {info ? `${MODE_CONFIG[info.mode].label} (${MODE_CONFIG[info.mode].subtitle})` : '—'}
                </strong>
              </p>
            </>
          )}
        </div>

        {/* Host waiting panel (survives F5 cleanly!) */}
        {isHost && (
          <div className="mt-5 space-y-3">
            <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4 text-center">
              <div className="text-[11px] font-bold uppercase tracking-widest text-orange-300">
                Код комнаты
              </div>
              <div className="mt-1 font-mono text-3xl font-black tracking-[0.22em] text-white">
                {code}
              </div>
              <div className="mt-2 flex items-center justify-center gap-2 text-xs text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                <span>Ждём друга · активна ещё {formatTtl(ttlMs)}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                readOnly
                value={inviteUrl}
                onFocus={(e) => e.target.select()}
                className="w-full rounded-xl border border-white/12 bg-[#0b0d12] px-3 py-2.5 font-mono text-xs text-zinc-200"
              />
              <button
                type="button"
                onClick={copyLink}
                className="shrink-0 rounded-xl bg-[#ff5500] px-4 py-2 text-xs font-black uppercase text-white hover:brightness-110 cursor-pointer"
              >
                {copied ? 'Скопировано!' : 'Копировать'}
              </button>
            </div>

            <button
              type="button"
              onClick={shareLink}
              className="w-full rounded-xl border border-white/12 bg-white/5 py-2.5 text-xs font-bold text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              Поделиться ссылкой
            </button>
          </div>
        )}

        {/* Room settings summary */}
        {info && (
          <div className="mt-5 grid grid-cols-2 gap-2.5 text-sm">
            <div className="rounded-xl border border-white/8 bg-[#0b0d12] p-3 text-center">
              <div className="text-[11px] text-zinc-500">Дивизион</div>
              <div className="font-bold text-white">{MODE_CONFIG[info.mode].label}</div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#0b0d12] p-3 text-center">
              <div className="text-[11px] text-zinc-500">Таймер раунда</div>
              <div className="font-mono text-base font-black text-white">
                {info.settings.roundSeconds} сек
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#0b0d12] p-3 text-center">
              <div className="text-[11px] text-zinc-500">Старт</div>
              <div className="font-bold text-white">
                с {pluralLettersGen(info.settings.startLength)}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#0b0d12] p-3 text-center">
              <div className="text-[11px] text-zinc-500">Условия победы</div>
              <div className="font-mono text-base font-black text-white">
                {info.settings.targetScore} очк. / {info.settings.hp} HP
              </div>
            </div>
          </div>
        )}

        {err && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {err}
          </div>
        )}

        {isHost ? (
          <button
            type="button"
            onClick={cancelRoom}
            className="mt-5 w-full rounded-xl border border-rose-500/30 bg-rose-500/10 py-3 text-xs font-black uppercase tracking-wider text-rose-300 hover:bg-rose-500/20 cursor-pointer"
          >
            Закрыть комнату
          </button>
        ) : (
          <button
            type="button"
            disabled={!connected || joining}
            onClick={accept}
            className="mt-6 w-full rounded-2xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] py-3.5 text-sm font-black uppercase tracking-wider text-white shadow-lg shadow-orange-600/25 hover:brightness-110 disabled:opacity-45 cursor-pointer"
          >
            {joining ? 'Подключение...' : 'Принять вызов'}
          </button>
        )}
      </div>
    </div>
  );
}
