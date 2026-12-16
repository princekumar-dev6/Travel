import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import type { PlaceSearchResult } from '../types/travel';
import { BlurImage } from './BlurImage';

export interface FeaturedCardItem {
  place: PlaceSearchResult;
  wikiSlug: string;
  tagline: string;
  fallbackGradient: string;
}

export const FEATURED_CARDS: FeaturedCardItem[] = [
  {
    place: {
      id: 'feat_himachal',
      name: 'Himachal Pradesh',
      displayName: 'Himachal Pradesh, India',
      country: 'India',
      state: 'Himachal Pradesh',
      lat: 31.9292,
      lng: 77.1828,
      bbox: [75.58, 30.38, 79.0, 33.25],
      placeKind: 'region',
    },
    wikiSlug: 'Himachal_Pradesh',
    tagline: 'Himalayan Valleys & Passes',
    fallbackGradient: 'from-sky-900 via-slate-900 to-cyan-950',
  },
  {
    place: {
      id: 'feat_kyoto',
      name: 'Kyoto',
      displayName: 'Kyoto, Japan',
      country: 'Japan',
      lat: 35.0116,
      lng: 135.7681,
      placeKind: 'city',
    },
    wikiSlug: 'Kyoto',
    tagline: 'Temples & Lantern Streets',
    fallbackGradient: 'from-rose-950 via-slate-900 to-amber-950',
  },
  {
    place: {
      id: 'feat_interlaken',
      name: 'Interlaken',
      displayName: 'Interlaken, Switzerland',
      country: 'Switzerland',
      lat: 46.6863,
      lng: 7.8632,
      placeKind: 'city',
    },
    wikiSlug: 'Interlaken',
    tagline: 'Emerald Lakes & Alps',
    fallbackGradient: 'from-emerald-950 via-slate-900 to-teal-950',
  },
  {
    place: {
      id: 'feat_reykjavik',
      name: 'Reykjavik',
      displayName: 'Reykjavik, Iceland',
      country: 'Iceland',
      lat: 64.1466,
      lng: -21.9426,
      placeKind: 'city',
    },
    wikiSlug: 'Reykjav%C3%ADk',
    tagline: 'Glaciers & Northern Skies',
    fallbackGradient: 'from-cyan-950 via-slate-900 to-indigo-950',
  },
  {
    place: {
      id: 'feat_santorini',
      name: 'Santorini',
      displayName: 'Santorini, Greece',
      country: 'Greece',
      lat: 36.3932,
      lng: 25.4615,
      placeKind: 'city',
    },
    wikiSlug: 'Santorini',
    tagline: 'Aegean Caldera Sunsets',
    fallbackGradient: 'from-amber-950 via-slate-900 to-sky-950',
  },
];

interface LandingShowcaseProps {
  onSelectPlace: (place: PlaceSearchResult) => void;
}

export const LandingShowcase: React.FC<LandingShowcaseProps> = ({
  onSelectPlace,
}) => {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;

    Promise.allSettled(
      FEATURED_CARDS.map(async (card) => {
        const res = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${card.wikiSlug}`
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          thumbnail?: { source: string };
          originalimage?: { source: string };
        };
        const url = data.thumbnail?.source || data.originalimage?.source;
        return url ? { id: card.place.id, url } : null;
      })
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) {
          next[r.value.id] = r.value.url;
        }
      }
      setThumbs(next);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="fixed bottom-4 left-3 right-3 sm:bottom-6 sm:left-4 sm:right-24 z-20 flex flex-col gap-2.5 sm:gap-3 pointer-events-none animate-slide-up">
      {/* Editorial Headline with Dark Scrim for Readability over Bright Maps */}
      <div className="max-w-md sm:max-w-lg px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl bg-slate-950/88 border border-white/15 backdrop-blur-xl shadow-2xl">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-[10px] sm:text-[11px] font-semibold text-sky-300 mb-1">
          <Sparkles className="w-3 h-3 text-amber-400" />
          Zero-login · 3D Terrain · Open World Data
        </div>
        <h2 className="font-display font-extrabold text-xl sm:text-3xl text-white tracking-tight">
          Fly anywhere on Earth.
        </h2>
        <p className="text-[11px] sm:text-sm text-slate-200 mt-0.5 sm:mt-1">
          Pick a dream destination below or search any city or region to see its
          real views, top spots, and routes.
        </p>
      </div>

      {/* Photo-Backed Destination Cards (Touch-Friendly Snap Scroll) */}
      <div className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto custom-scroll snap-x snap-mandatory pb-1 pointer-events-auto">
        {FEATURED_CARDS.map((card) => {
          const thumbUrl = thumbs[card.place.id];
          return (
            <button
              key={card.place.id}
              type="button"
              onClick={() => onSelectPlace(card.place)}
              className={`group relative w-40 sm:w-52 h-24 sm:h-28 snap-start rounded-2xl overflow-hidden border border-white/20 hover:border-sky-400/80 bg-gradient-to-br ${card.fallbackGradient} shadow-2xl shrink-0 text-left transition-all duration-300 hover:-translate-y-1`}
            >
              {thumbUrl && (
                <BlurImage
                  src={thumbUrl}
                  alt={card.place.name}
                  className="w-full h-full group-hover:scale-110 transition-transform duration-700"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-slate-950/15" />
              <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-slate-950/85 border border-white/25 backdrop-blur-md flex items-center justify-center text-white group-hover:bg-sky-400 group-hover:text-slate-950 group-hover:border-sky-300 transition">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </div>
              <div className="absolute bottom-2.5 left-3 right-3">
                <div className="font-display font-bold text-sm text-white leading-tight truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                  {card.place.name}
                </div>
                <div className="text-[11px] text-slate-200 truncate mt-0.5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                  {card.tagline}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
