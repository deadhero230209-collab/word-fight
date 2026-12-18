'use client';

import Link from 'next/link';
import { useGameStore } from '@/store/useGameStore';
import { Arena } from '@/components/Arena';
import { PostMatchReview } from '@/components/PostMatchReview';
import { GuestGate } from '@/components/GuestGate';

export default function PlayPage() {
  const ready = useGameStore((s) => s.ready);
  const token = useGameStore((s) => s.token);
  const me = useGameStore((s) => s.me);
  const connected = useGameStore((s) => s.connected);
  const resyncing = useGameStore((s) => s.resyncing);
  const activeMatch = useGameStore((s) => s.activeMatch);
  const matchEnd = useGameStore((s) => s.matchEnd);

  if (!ready) {
    return <div className="mx-auto max-w-4xl h-80 animate-pulse rounded-3xl bg-white/5" />;
  }
  if (!me) {
    return <GuestGate />;
  }
  if (activeMatch) {
    return <Arena match={activeMatch} />;
  }
  if (matchEnd) {
    return <PostMatchReview end={matchEnd} />;
  }

  // While WebSocket is reconnecting or waiting for match:resync after F5, never flash "No active match"
  if (token && (!connected || resyncing)) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center animate-pop-in">
        <div className="rounded-3xl border border-white/10 bg-[#12161f] p-8">
          <div className="mx-auto h-10 w-10 rounded-full border-4 border-[#ff5500]/30 border-t-[#ff5500] animate-spin" />
          <h1 className="mt-4 text-lg font-black text-white">Восстанавливаем сессию...</h1>
          <p className="mt-1.5 text-xs text-zinc-400">
            Подключаемся к серверу и проверяем ваш активный матч.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg py-16 text-center animate-pop-in">
      <div className="rounded-3xl border border-white/10 bg-[#12161f] p-8">
        <h1 className="text-xl font-black text-white">Нет активного матча</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Вернитесь в лобби, чтобы найти соперника в рейтинге 1v1, запустить тренировку с ботом или
          создать приватную комнату.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] px-6 py-3 text-sm font-black uppercase tracking-wider text-white hover:brightness-110"
        >
          Перейти в лобби
        </Link>
      </div>
    </div>
  );
}
