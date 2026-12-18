'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  getLevelInfo,
  MODE_CONFIG,
  MODES,
  type GameMode,
  type LeaderboardEntryDto,
} from '@wordfight/shared';
import { api } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';
import { LevelBadge, PlayerAvatar } from '@/components/LevelBadge';

export default function LeaderboardPage() {
  const globalMode = useGameStore((s) => s.mode);
  const me = useGameStore((s) => s.me);
  const [mode, setMode] = useState<GameMode>(globalMode);
  const [rows, setRows] = useState<LeaderboardEntryDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .leaderboard(mode, 100)
      .then((d) => alive && setRows(d))
      .catch(() => alive && setRows([]))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [mode]);

  return (
    <div className="mx-auto max-w-4xl space-y-5 animate-pop-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white">Лидерборд Word Fight</h1>
          <p className="text-xs text-zinc-400">
            Топ-100 игроков дивизиона (Level 10 Топ-100 — Challenger)
          </p>
        </div>
        <div className="flex rounded-xl border border-white/10 bg-[#12161f] p-1 self-start">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                mode === m ? 'bg-[#ff5500] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {MODE_CONFIG[m].label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#12161f]">
        {loading ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-white/5" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">
            В дивизионе {MODE_CONFIG[mode].label} пока нет игроков с рейтинговыми матчами.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/8 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                <th className="py-3 pl-4 sm:pl-6 pr-2 w-10">#</th>
                <th className="py-3 pr-2">Игрок</th>
                <th className="hidden sm:table-cell py-3 pr-3">Уровень</th>
                <th className="py-3 pr-2 sm:pr-3 text-right sm:text-left">Elo</th>
                <th className="hidden md:table-cell py-3 pr-3">W / L</th>
                <th className="py-3 pr-4 sm:pr-6 text-right">Стат.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((p) => {
                const total = p.wins + p.losses;
                const wr = total ? Math.round((p.wins / total) * 100) : 0;
                const info = getLevelInfo(p.elo);
                const isMe = me?.user.id === p.userId;

                return (
                  <tr
                    key={p.userId}
                    className={`hover:bg-white/[0.03] transition-colors ${
                      isMe ? 'bg-orange-500/[0.07]' : ''
                    }`}
                  >
                    <td className="py-3 pl-4 sm:pl-6 pr-2 font-mono font-black text-zinc-400">
                      {p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : `#${p.rank}`}
                    </td>
                    <td className="py-3 pr-2 max-w-[140px] sm:max-w-none">
                      <Link
                        href={`/profile/${p.userId}`}
                        className="inline-flex items-center gap-2 font-bold text-white hover:text-[#ff5500] min-w-0"
                      >
                        <span className="sm:hidden">
                          <LevelBadge elo={p.elo} size="sm" showProgress={false} />
                        </span>
                        <span className="hidden sm:inline-flex">
                          <PlayerAvatar username={p.username} size="sm" />
                        </span>
                        <span className="truncate">{p.username}</span>
                        {p.level === 10 && p.rank <= 100 && (
                          <span className="hidden sm:inline rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-black uppercase text-rose-300">
                            Challenger
                          </span>
                        )}
                      </Link>
                    </td>
                    <td className="hidden sm:table-cell py-3 pr-3">
                      <div className="inline-flex items-center gap-2">
                        <LevelBadge elo={p.elo} size="sm" showProgress={false} />
                        <span className="text-xs text-zinc-400">{info.title}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-2 sm:pr-3 text-right sm:text-left font-mono text-sm sm:text-base font-black text-white tabular-nums">
                      {p.elo}
                    </td>
                    <td className="hidden md:table-cell py-3 pr-3 font-mono text-xs whitespace-nowrap text-zinc-400">
                      <span className="text-emerald-400">{p.wins}</span> /{' '}
                      <span className="text-rose-400">{p.losses}</span>
                    </td>
                    <td className="py-3 pr-4 sm:pr-6 text-right font-mono text-xs whitespace-nowrap">
                      <div className="font-bold text-zinc-200">{wr}%</div>
                      <div className="md:hidden text-[10px] text-zinc-500">
                        <span className="text-emerald-400">{p.wins}W</span>/{p.losses}L
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
