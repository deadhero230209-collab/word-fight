'use client';

export function EloChart({ points }: { points: { at: string; elo: number }[] }) {
  if (points.length < 2) {
    return (
      <div className="flex h-44 items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#0b0d12]/60 text-sm text-zinc-500">
        Сыграйте хотя бы 1 рейтинговый матч, чтобы появился график Elo
      </div>
    );
  }

  const W = 640;
  const H = 200;
  const padX = 42;
  const padY = 20;

  const elos = points.map((p) => p.elo);
  const minVal = Math.min(...elos) - 25;
  const maxVal = Math.max(...elos) + 25;
  const span = Math.max(50, maxVal - minVal);

  const coords = points.map((p, i) => {
    const x = padX + (i / (points.length - 1)) * (W - padX * 2);
    const y = H - padY - ((p.elo - minVal) / span) * (H - padY * 2);
    return { x, y, elo: p.elo, at: p.at };
  });

  const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const area = `${line} L${coords[coords.length - 1].x.toFixed(1)},${(H - padY).toFixed(1)} L${coords[0].x.toFixed(1)},${(H - padY).toFixed(1)} Z`;

  const gridTicks = [0, 0.5, 1].map((t) => ({
    y: padY + t * (H - padY * 2),
    label: Math.round(maxVal - t * span),
  }));

  const delta = elos[elos.length - 1] - elos[0];
  const stroke = delta >= 0 ? '#10b981' : '#f43f5e';

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-white/8 bg-[#0b0d12]/80 p-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-48 w-full">
        <defs>
          <linearGradient id="wfEloArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {gridTicks.map((g, idx) => (
          <g key={idx}>
            <line
              x1={padX}
              x2={W - padX}
              y1={g.y}
              y2={g.y}
              stroke="rgba(255,255,255,0.07)"
              strokeDasharray="4 4"
            />
            <text
              x={padX - 8}
              y={g.y + 4}
              textAnchor="end"
              fill="#71717a"
              fontSize="11"
              fontFamily="ui-monospace, monospace"
            >
              {g.label}
            </text>
          </g>
        ))}

        <path d={area} fill="url(#wfEloArea)" />
        <path d={line} fill="none" stroke={stroke} strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" />

        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="4" fill="#0b0d12" stroke={stroke} strokeWidth="2.5">
              <title>{`${c.elo} Elo — ${new Date(c.at).toLocaleString()}`}</title>
            </circle>
          </g>
        ))}
      </svg>
    </div>
  );
}
