import React from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import type { TopSpot } from '../types/travel';
import { formatDistance } from '../utils/geo';

interface NearbyStripProps {
  spots: TopSpot[];
  onSelectSpot: (spot: TopSpot) => void;
}

export const NearbyStrip: React.FC<NearbyStripProps> = ({
  spots,
  onSelectSpot,
}) => {
  if (spots.length === 0) return null;

  return (
    <div className="fixed bottom-6 left-[428px] right-24 z-20 hidden lg:flex flex-col items-start gap-2 pointer-events-none">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-white bg-slate-950/90 border border-white/15 backdrop-blur-xl px-3 py-1 rounded-full shadow-lg">
        Hop to Nearby Top Spots
      </div>
      <div className="w-full flex items-center gap-2.5 overflow-x-auto custom-scroll pb-1 pointer-events-auto">
        {spots.slice(0, 8).map((spot) => (
          <button
            key={spot.id}
            type="button"
            onClick={() => onSelectSpot(spot)}
            className="flex items-center gap-2.5 p-1.5 pr-3.5 rounded-2xl bg-slate-950/95 hover:bg-slate-900 border border-white/20 hover:border-sky-400/70 backdrop-blur-xl shadow-2xl shrink-0 transition group"
          >
            {spot.thumbnailUrl ? (
              <img
                src={spot.thumbnailUrl}
                alt={spot.name}
                className="w-10 h-10 rounded-xl object-cover border border-white/10"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center">
                <MapPin className="w-4 h-4 text-sky-400" />
              </div>
            )}
            <div className="text-left">
              <div className="text-xs font-semibold text-white group-hover:text-sky-300 max-w-[130px] truncate transition">
                {spot.name}
              </div>
              <div className="text-[10px] text-slate-300 flex items-center gap-1">
                <span>
                  {typeof spot.distanceKm === 'number'
                    ? formatDistance(spot.distanceKm)
                    : spot.badge}
                </span>
                <ArrowRight className="w-2.5 h-2.5 opacity-60 group-hover:translate-x-0.5 transition" />
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
