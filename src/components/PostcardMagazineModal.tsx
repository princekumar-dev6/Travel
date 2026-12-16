import React from 'react';
import {
  Check,
  Clock,
  Globe,
  Mountain,
  Share2,
  Sparkles,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import type { DestinationIntel } from '../types/travel';
import { BlurImage } from './BlurImage';
import { SeasonChart } from './SeasonChart';

interface PostcardMagazineModalProps {
  open: boolean;
  intel: DestinationIntel;
  localTimeLabel?: string;
  copiedShare: boolean;
  onCopyShareLink: () => void;
  onClose: () => void;
}

export const PostcardMagazineModal: React.FC<PostcardMagazineModalProps> = ({
  open,
  intel,
  localTimeLabel,
  copiedShare,
  onCopyShareLink,
  onClose,
}) => {
  if (!open) return null;

  const { place, photos, famousFor, summary, activities, weather } = intel;
  const hero = photos[0];
  const gallery = photos.slice(1, 9);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-2xl overflow-y-auto custom-scroll animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-5xl mx-auto px-5 py-8 sm:py-10 space-y-8"
      >
        {/* Top Floating Editorial Bar */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition"
          >
            <Globe className="w-4 h-4 text-sky-400" />
            Return to 3D Map
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCopyShareLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-xs font-semibold text-sky-200 transition"
            >
              {copiedShare ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  Link Copied
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  Share Destination
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hero Magazine Spread */}
        <div className="relative rounded-3xl overflow-hidden border border-white/15 shadow-2xl h-[360px] sm:h-[440px]">
          {hero ? (
            <BlurImage
              src={hero.url}
              alt={place.name}
              className="w-full h-full"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-sky-950 via-slate-900 to-indigo-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />

          <div className="absolute bottom-6 left-6 right-6 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 rounded-full bg-sky-500/25 border border-sky-400/40 text-sky-200 font-semibold uppercase tracking-wider text-[10px]">
                {place.placeKind}
              </span>
              {localTimeLabel && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/75 border border-white/15 text-slate-200">
                  <Clock className="w-3 h-3 text-amber-400" />
                  {localTimeLabel}
                </span>
              )}
              {typeof weather?.elevationM === 'number' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/75 border border-white/15 text-emerald-300">
                  <Mountain className="w-3 h-3" />
                  {weather.elevationM.toLocaleString()} m
                </span>
              )}
              {weather?.sunrise && weather?.sunset && (
                <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-950/75 border border-white/15 text-amber-200">
                  <span className="inline-flex items-center gap-1">
                    <Sunrise className="w-3 h-3 text-amber-400" />
                    {weather.sunrise.slice(11, 16)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Sunset className="w-3 h-3 text-orange-400" />
                    {weather.sunset.slice(11, 16)}
                  </span>
                </span>
              )}
            </div>

            <h1 className="font-display font-extrabold text-3xl sm:text-5xl text-white tracking-tight drop-shadow">
              {place.name}
            </h1>
            <p className="text-sm text-slate-200/90 max-w-2xl leading-relaxed">
              {summary}
            </p>
          </div>
        </div>

        {/* Famous For & Season Chart Split */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div className="p-5 rounded-3xl bg-white/[0.04] border border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <Sparkles className="w-4 h-4" />
              Why {place.name} Is Famous
            </div>
            <div className="flex flex-wrap gap-2">
              {famousFor.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-sky-500/20 to-emerald-500/15 border border-sky-400/25 text-sky-100"
                >
                  {tag}
                </span>
              ))}
            </div>

            {activities.length > 0 && (
              <div className="pt-2 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Signature Experiences
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activities.slice(0, 4).map((act) => (
                    <div
                      key={act.id}
                      className="p-2.5 rounded-xl bg-white/5 border border-white/10"
                    >
                      <div className="text-xs font-semibold text-white truncate">
                        {act.title}
                      </div>
                      <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                        {act.description}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {weather?.monthlyClimate && (
            <SeasonChart months={weather.monthlyClimate} />
          )}
        </div>

        {/* Bento Visual Photo Gallery */}
        {gallery.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display font-bold text-lg text-white">
              Visual Postcards from {place.name}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {gallery.map((photo, idx) => (
                <div
                  key={photo.id}
                  className={`relative rounded-2xl overflow-hidden border border-white/15 group ${
                    idx === 0 ? 'col-span-2 row-span-2 h-64 sm:h-72' : 'h-32 sm:h-36'
                  }`}
                >
                  <BlurImage
                    src={photo.thumbUrl}
                    alt={photo.title}
                    className="w-full h-full group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-slate-950/90 to-transparent opacity-0 group-hover:opacity-100 transition">
                    <div className="text-[10px] text-white truncate">
                      {photo.title}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
