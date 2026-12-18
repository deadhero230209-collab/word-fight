'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { isMuted, setMuted } from '@/lib/sound';
import { LevelBadge } from './LevelBadge';
import { HowToPlayModal } from './HowToPlayModal';
import { SignOutModal } from './SignOutModal';

export function Header() {
  const pathname = usePathname();
  const me = useGameStore((s) => s.me);
  const mode = useGameStore((s) => s.mode);
  const connected = useGameStore((s) => s.connected);
  const activeMatch = useGameStore((s) => s.activeMatch);
  const [muted, setMutedState] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);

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
    <>
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[#0b0d12]/88 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between px-3 sm:px-4 gap-2">
          <div className="flex items-center gap-4 sm:gap-6 min-w-0">
            <Link href="/" className="flex items-center gap-2 group shrink-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff5500] to-[#ff8c00] font-black text-white shadow-lg shadow-orange-600/25 group-hover:scale-105 transition-transform">
                W
              </div>
              <div className="leading-tight">
                <div className="text-base font-black tracking-tight text-white">
                  WORD<span className="text-[#ff5500]">FIGHT</span>
                </div>
                <div className="hidden xs:block sm:block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              title="Правила игры"
              className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-xs font-bold text-zinc-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <span>?</span>
              <span className="hidden md:inline">Правила</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Включить звук' : 'Выключить звук'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-sm text-zinc-300 hover:bg-white/10 transition-colors cursor-pointer"
            >
              {muted ? '🔇' : '🔊'}
            </button>

            {me && rating && (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/profile"
                  className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] pl-1.5 pr-2.5 py-1 hover:border-white/20 transition-colors"
                >
                  <LevelBadge elo={rating.elo} size="sm" />
                  <div className="leading-tight max-w-[96px] sm:max-w-none">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">
                      <span className="truncate">{me.user.username}</span>
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`}
                        title={connected ? 'Подключено к серверу' : 'Переподключение...'}
                      />
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-semibold text-zinc-400">
                      {rating.elo} Elo
                    </div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setSignOutOpen(true)}
                  title="Выйти / сохранить код аккаунта"
                  className="hidden sm:inline-flex px-2.5 py-2 rounded-lg text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
                >
                  Выйти
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile nav strip — includes Выйти so phone users can switch/recover accounts */}
        <div className="flex sm:hidden items-center justify-around border-t border-white/5 px-2 py-1.5 bg-[#0b0d12]/95">
          {navLink('/', 'Лобби')}
          {activeMatch && navLink('/play', 'Арена')}
          {navLink('/leaderboard', 'Топ')}
          {me && navLink('/profile', 'Профиль')}
          {me && (
            <button
              type="button"
              onClick={() => setSignOutOpen(true)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-400 hover:text-rose-300 cursor-pointer"
            >
              Выйти
            </button>
          )}
        </div>
      </header>

      {rulesOpen && <HowToPlayModal onClose={() => setRulesOpen(false)} />}
      {signOutOpen && <SignOutModal onClose={() => setSignOutOpen(false)} />}
    </>
  );
}
