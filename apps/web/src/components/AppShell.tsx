'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useGameStore } from '@/store/useGameStore';
import { Header } from './Header';

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const bootstrap = useGameStore((s) => s.bootstrap);
  const matchLaunchSeq = useGameStore((s) => s.matchLaunchSeq);
  const errorBanner = useGameStore((s) => s.errorBanner);
  const clearError = useGameStore((s) => s.clearError);
  const lastLaunch = useRef(matchLaunchSeq);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (matchLaunchSeq > lastLaunch.current) {
      lastLaunch.current = matchLaunchSeq;
      if (pathname !== '/play') router.push('/play');
    }
  }, [matchLaunchSeq, pathname, router]);

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      {errorBanner && (
        <div className="mx-auto mt-3 w-full max-w-6xl px-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={clearError}
              className="text-xs font-bold uppercase tracking-wider text-rose-300 hover:text-white cursor-pointer"
            >
              Закрыть
            </button>
          </div>
        </div>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
