import React from 'react';
import { Mountain } from 'lucide-react';

interface ElevationSparklineProps {
  points: Array<{ label: string; elevationM: number }>;
}

export const ElevationSparkline: React.FC<ElevationSparklineProps> = ({
  points,
}) => {
  if (!points || points.length < 2) return null;

  const elevs = points.map((p) => p.elevationM);
  const minE = Math.min(...elevs);
  const maxE = Math.max(...elevs);
  const span = Math.max(50, maxE - minE);

  const width = 320;
  const height = 64;
  const padX = 12;
  const padY = 10;

  const coords = points.map((p, idx) => {
    const x =
      padX + (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
    const y =
      height -
      padY -
      ((p.elevationM - minE) / span) * (height - padY * 2);
    return { x, y, ...p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`;

  return (
    <div className="p-2.5 rounded-xl bg-slate-900/80 border border-white/10 space-y-1.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="flex items-center gap-1 font-semibold text-emerald-300">
          <Mountain className="w-3 h-3" />
          Elevation Profile
        </span>
        <span className="text-slate-400">
          {minE.toLocaleString()} m → {maxE.toLocaleString()} m peak
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-14 overflow-visible"
      >
        <defs>
          <linearGradient id="elevGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#elevGrad)" />
        <path
          d={linePath}
          fill="none"
          stroke="#6ee7b7"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {coords.map((c, i) => (
          <g key={`${c.label}_${i}`}>
            <circle
              cx={c.x}
              cy={c.y}
              r="3.2"
              fill="#fbbf24"
              stroke="#020617"
              strokeWidth="1.5"
            />
          </g>
        ))}
      </svg>

      <div className="flex items-center justify-between gap-2 text-[9px] text-slate-400">
        {points.slice(0, 4).map((p, idx) => (
          <span key={`${p.label}_${idx}`} className="truncate">
            {idx + 1}. {p.label} ({p.elevationM}m)
          </span>
        ))}
      </div>
    </div>
  );
};
