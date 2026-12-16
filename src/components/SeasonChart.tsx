import React from 'react';
import { Calendar, CloudRain, Snowflake, Sun } from 'lucide-react';
import type { MonthlyClimatePoint } from '../types/travel';

interface SeasonChartProps {
  months: MonthlyClimatePoint[];
}

export const SeasonChart: React.FC<SeasonChartProps> = ({ months }) => {
  if (!months || months.length === 0) return null;

  const temps = months.map((m) => m.avgTempC);
  const minT = Math.min(...temps, 0);
  const maxT = Math.max(...temps, 30);
  const range = Math.max(10, maxT - minT);

  const bestMonths = months.filter((m) => m.tag === 'best').map((m) => m.month);
  const snowMonths = months.filter((m) => m.tag === 'snow').map((m) => m.month);

  return (
    <div className="p-3.5 rounded-2xl bg-slate-900/95 border border-white/15 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
          <Calendar className="w-3.5 h-3.5 text-emerald-400" />
          Best Time to Visit
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          <span className="flex items-center gap-1 text-emerald-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Ideal
          </span>
          <span className="flex items-center gap-1 text-sky-300">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            Snow
          </span>
          <span className="flex items-center gap-1 text-indigo-300">
            <span className="w-2 h-2 rounded-full bg-indigo-400" />
            Rain
          </span>
        </div>
      </div>

      {/* 12-Month Visual Bar Chart */}
      <div className="grid grid-cols-12 gap-1 items-end h-20 pt-2">
        {months.map((m) => {
          const pct = Math.max(18, Math.round(((m.avgTempC - minT) / range) * 100));
          const barColor =
            m.tag === 'best'
              ? 'bg-gradient-to-t from-emerald-500/80 to-emerald-300'
              : m.tag === 'snow'
                ? 'bg-gradient-to-t from-sky-500/80 to-cyan-200'
                : m.tag === 'rainy'
                  ? 'bg-gradient-to-t from-indigo-500/80 to-blue-300'
                  : 'bg-gradient-to-t from-slate-600 to-slate-400';

          return (
            <div
              key={m.month}
              title={`${m.month}: avg ${m.avgTempC}°C, ${m.precipMm}mm rain`}
              className="flex flex-col items-center h-full justify-end gap-1 group"
            >
              <span className="text-[9px] text-slate-400 opacity-0 group-hover:opacity-100 transition">
                {m.avgTempC}°
              </span>
              <div className="w-full flex-1 flex items-end">
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full rounded-t-md ${barColor} transition-all duration-300 group-hover:brightness-125`}
                />
              </div>
              <span className="text-[9px] text-slate-400 font-medium">
                {m.month[0]}
              </span>
            </div>
          );
        })}
      </div>

      {/* Quick Seasonal Recommendation Pills */}
      <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px]">
        {bestMonths.length > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
            <Sun className="w-2.5 h-2.5" />
            Best: {bestMonths.slice(0, 4).join(', ')}
          </span>
        )}
        {snowMonths.length > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/25">
            <Snowflake className="w-2.5 h-2.5" />
            Snow: {snowMonths.slice(0, 3).join(', ')}
          </span>
        )}
        {months.some((m) => m.tag === 'rainy') && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/25">
            <CloudRain className="w-2.5 h-2.5" />
            Wet:{' '}
            {months
              .filter((m) => m.tag === 'rainy')
              .slice(0, 3)
              .map((m) => m.month)
              .join(', ')}
          </span>
        )}
      </div>
    </div>
  );
};
