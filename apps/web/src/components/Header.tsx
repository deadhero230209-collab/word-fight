'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { isMuted, setMuted } from '@/lib/sound';
import { LevelBadge } from './LevelBadge';

export function Header() {
  const pathname = usePathname();
  const me = useGameStore((s) => s.me);
  const mode = useGameStore((s) => s.mode);
  const connected = useGameStore((s) => s.connected);
  const activeMatch = useGameStore((s) => s.activeMatch);
  const signOut = useGameStore((s) => s.signOut);
  const [muted, setMutedState] = useState(false);

  useEffect(() => {
    setMutedState(isMuted());
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  const navLink = (href: string, label: string) => {
    const active = pathname === href || (href !== '/' && pathname.startsWith(href));
    return (
      <Link
        href={href}
        className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
          active
            ? 'bg-white/10 text-white'
            : 'text-zinc-400 hover:text-white hover:bg-white/5'
        }`}
      >
        {label}
      </Link>
    );
  };

  const rating = me?.ratings[mode];

  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-[#0b0d12]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 gap-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff5500] to-[#ff8c00] font-black text-white shadow-lg shadow-orange-600/25 group-hover:scale-105 transition-transform">
              W
            </div>
            <div className="leading-tight">
              <div className="text-base font-black tracking-tight text-white">
                WORD<span className="text-[#ff5500]">FIGHT</span>
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                1v1 Word Arena
              </div>
            </div>
          </Link>

          <nav className="hidden sm:flex items-center gap-1">
            {navLink('/', 'Лобби')}
            {activeMatch && navLink('/play', 'Арена ●')}
            {navLink('/leaderboard', 'Лидерборд')}
            {me && navLink('/profile', 'Профиль')}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Включить звук' : 'Выключить звук'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-sm text-zinc-300 hover:bg-white/10 transition-colors cursor-pointer"
          >
            {muted ? '🔇' : '🔊'}
          </button>

          {me && rating && (
            <div className="flex items-center gap-2">
              <Link
                href="/profile"
                className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] pl-2 pr-3 py-1 hover:border-white/20 transition-colors"
              >
                <LevelBadge elo={rating.elo} size="sm" />
                <div className="hidden xs:block sm:block leading-tight">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                    <span>{me.user.username}</span>
                    <span
                      className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`}
                      title={connected ? 'Подключено к серверу' : 'Переподключение...'}
                    />
                  </div>
                  <div className="text-[11px] font-semibold text-zinc-400">
                    {rating.elo} Elo · {mode === 'common' ? 'Common' : 'All-Include'}
                  </div>
                </div>
              </Link>
              <button
                type="button"
                onClick={signOut}
                title="Сменить аккаунт"
                className="hidden md:inline-flex px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-zinc-200 hover:bg-white/5 transition-colors cursor-pointer"
              >
                Выйти
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile bottom nav strip */}
      <div className="flex sm:hidden items-center justify-around border-t border-white/5 px-2 py-1.5 bg-[#0b0d12]/90">
        {navLink('/', 'Лобби')}
        {activeMatch && navLink('/play', 'Арена')}
        {navLink('/leaderboard', 'Топ')}
        {me && navLink('/profile', 'Профиль')}
      </div>
    </header>
  );
}
