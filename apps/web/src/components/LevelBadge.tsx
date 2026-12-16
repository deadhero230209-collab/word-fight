'use client';

import { getLevelInfo, levelProgress } from '@wordfight/shared';

interface LevelBadgeProps {
  elo: number;
  size?: 'sm' | 'md' | 'lg';
  showProgress?: boolean;
}

const SIZES = {
  sm: { px: 30, stroke: 3, text: 'text-xs' },
  md: { px: 42, stroke: 3.5, text: 'text-sm' },
  lg: { px: 56, stroke: 4, text: 'text-xl' },
};

export function LevelBadge({ elo, size = 'md', showProgress = true }: LevelBadgeProps) {
  const info = getLevelInfo(elo);
  const progress = showProgress ? levelProgress(elo) : 1;
  const { px, stroke, text } = SIZES[size];
  const r = (px - stroke) / 2;
  const circ = 2 * Math.PI * r;
  // 270-degree Faceit-like gauge starting from bottom-left
  const arcLen = circ * 0.75;
  const filled = arcLen * Math.max(0.08, progress);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0 select-none"
      style={{ width: px, height: px }}
      title={`Level ${info.level} — ${info.title} (${elo} Elo)`}
    >
      <svg width={px} height={px} viewBox={`0 0 ${px} ${px}`} className="overflow-visible">
        <circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          fill="rgba(11, 13, 18, 0.9)"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={stroke}
          strokeDasharray={`${arcLen} ${circ}`}
          strokeLinecap="round"
          transform={`rotate(135 ${px / 2} ${px / 2})`}
        />
        <circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          fill="none"
          stroke={info.color}
          strokeWidth={stroke}
          strokeDasharray={`${filled} ${circ}`}
          strokeLinecap="round"
          transform={`rotate(135 ${px / 2} ${px / 2})`}
          style={{
            filter: `drop-shadow(0 0 6px ${info.color}66)`,
            transition: 'stroke-dasharray 0.6s ease',
          }}
        />
      </svg>
      <span
        className={`absolute font-black tracking-tight ${text}`}
        style={{ color: info.color }}
      >
        {info.level}
      </span>
    </div>
  );
}

const PALETTE = [
  'from-orange-500 to-amber-600',
  'from-sky-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-rose-500 to-pink-600',
  'from-violet-500 to-purple-600',
  'from-cyan-500 to-blue-600',
];

export function PlayerAvatar({
  username,
  isBot = false,
  size = 'md',
}: {
  username: string;
  isBot?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  let hash = 0;
  for (let i = 0; i < username.length; i++) hash = (hash * 31 + username.charCodeAt(i)) | 0;
  const grad = isBot ? 'from-slate-600 to-zinc-800' : PALETTE[Math.abs(hash) % PALETTE.length];
  const dim =
    size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm';

  return (
    <div
      className={`${dim} rounded-xl bg-gradient-to-br ${grad} flex items-center justify-center font-extrabold text-white shadow-inner ring-1 ring-white/15 shrink-0 select-none`}
    >
      {isBot ? 'BOT' : username.slice(0, 2).toUpperCase()}
    </div>
  );
}
