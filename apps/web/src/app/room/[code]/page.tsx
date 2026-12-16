'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MODE_CONFIG, type RoomInfoDto } from '@wordfight/shared';
import { api } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';
import { GuestGate } from '@/components/GuestGate';

export default function RoomInvitePage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code ?? '').toUpperCase();

  const ready = useGameStore((s) => s.ready);
  const me = useGameStore((s) => s.me);
  const connected = useGameStore((s) => s.connected);
  const joinRoom = useGameStore((s) => s.joinRoom);

  const [info, setInfo] = useState<RoomInfoDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!code) return;
    let alive = true;
    setLoading(true);
    api
      .room(code)
      .then((r) => alive && setInfo(r))
      .catch((e) => alive && setErr(e instanceof Error ? e.message : 'Комната не найдена'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [code]);

  if (!ready || loading) {
    return <div className="mx-auto max-w-md h-64 animate-pulse rounded-3xl bg-white/5" />;
  }

  if (err && !info) {
    return (
      <div className="mx-auto max-w-md py-12 text-center animate-pop-in">
        <div className="rounded-3xl border border-rose-500/30 bg-[#12161f] p-7">
          <h1 className="text-xl font-black text-white">Комната {code} недоступна</h1>
          <p className="mt-2 text-sm text-zinc-400">{err}</p>
          <Link
            href="/"
            className="mt-5 inline-block rounded-xl bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/15"
          >
            Вернуться в лобби
          </Link>
        </div>
      </div>
    );
  }

  if (!me) {
    return (
      <GuestGate
        title={`Приглашение в комнату ${code}`}
        subtitle={
          info
            ? `${info.host} вызывает вас на дружеский матч (${MODE_CONFIG[info.mode].label}). Введите ник, чтобы принять вызов.`
            : 'Введите никнейм, чтобы войти в комнату.'
        }
        cta="Войти и перейти к матчу"
      />
    );
  }

  const accept = async () => {
    setJoining(true);
    setErr(null);
    const res = await joinRoom(code);
    setJoining(false);
    if (!res.ok) setErr(res.error ?? 'Не удалось войти');
  };

  return (
    <div className="mx-auto max-w-md py-10 animate-pop-in">
      <div className="rounded-3xl border border-white/12 bg-[#12161f] p-7 shadow-2xl">
        <div className="text-center">
          <span className="inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-black uppercase tracking-widest text-emerald-300">
            Private Room · {code}
          </span>
          <h1 className="mt-3 text-2xl font-black text-white">
            Вызов от <span className="text-[#ff5500]">{info?.host}</span>
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Дивизион: <strong className="text-white">{info ? MODE_CONFIG[info.mode].label : '—'}</strong>
          </p>
        </div>

        {info && (
          <div className="mt-5 grid grid-cols-2 gap-2.5 text-sm">
            <div className="rounded-xl border border-white/8 bg-[#0b0d12] p-3 text-center">
              <div className="text-[11px] text-zinc-500">Таймер раунда</div>
              <div className="font-mono text-lg font-black text-white">{info.settings.roundSeconds}с</div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#0b0d12] p-3 text-center">
              <div className="text-[11px] text-zinc-500">Жизни</div>
              <div className="font-mono text-lg font-black text-white">{info.settings.hp} HP</div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#0b0d12] p-3 text-center">
              <div className="text-[11px] text-zinc-500">Старт с длины</div>
              <div className="font-mono text-lg font-black text-white">{info.settings.startLength} букв</div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#0b0d12] p-3 text-center">
              <div className="text-[11px] text-zinc-500">До победы</div>
              <div className="font-mono text-lg font-black text-white">{info.settings.targetScore} очк.</div>
            </div>
          </div>
        )}

        {err && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {err}
          </div>
        )}

        <button
          type="button"
          disabled={!connected || joining}
          onClick={accept}
          className="mt-6 w-full rounded-2xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] py-3.5 text-sm font-black uppercase tracking-wider text-white shadow-lg shadow-orange-600/25 hover:brightness-110 disabled:opacity-45 cursor-pointer"
        >
          {joining ? 'Подключение...' : 'Принять вызов'}
        </button>
      </div>
    </div>
  );
}
