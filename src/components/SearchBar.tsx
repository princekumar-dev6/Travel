import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bookmark,
  Compass,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { searchPlaces } from '../services/openApis';
import type { OriginLocation, PlaceSearchResult } from '../types/travel';

interface SearchBarProps {
  origin: OriginLocation;
  recentSearches: PlaceSearchResult[];
  savedCount: number;
  visitedCount: number;
  visitedCountriesCount: number;
  selectedPlace: PlaceSearchResult | null;
  onSelectPlace: (place: PlaceSearchResult) => void;
  onDetectOrigin: () => void;
  onSetCustomOrigin: (place: PlaceSearchResult) => void;
  onOpenWishlist: () => void;
  onGoHome: () => void;
}

export const FEATURED_DESTINATIONS: PlaceSearchResult[] = [
  {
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
  {
    id: 'feat_kyoto',
    name: 'Kyoto',
    displayName: 'Kyoto, Japan',
    country: 'Japan',
    lat: 35.0116,
    lng: 135.7681,
    placeKind: 'city',
  },
  {
    id: 'feat_interlaken',
    name: 'Interlaken',
    displayName: 'Interlaken, Switzerland',
    country: 'Switzerland',
    lat: 46.6863,
    lng: 7.8632,
    placeKind: 'city',
  },
  {
    id: 'feat_reykjavik',
    name: 'Reykjavik',
    displayName: 'Reykjavik, Iceland',
    country: 'Iceland',
    lat: 64.1466,
    lng: -21.9426,
    placeKind: 'city',
  },
  {
    id: 'feat_santorini',
    name: 'Santorini',
    displayName: 'Santorini, Greece',
    country: 'Greece',
    lat: 36.3932,
    lng: 25.4615,
    placeKind: 'city',
  },
];

export const SearchBar: React.FC<SearchBarProps> = ({
  origin,
  recentSearches,
  savedCount,
  visitedCount,
  visitedCountriesCount,
  onSelectPlace,
  onDetectOrigin,
  onSetCustomOrigin,
  onOpenWishlist,
  onGoHome,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [editingOrigin, setEditingOrigin] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setEditingOrigin(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = window.setTimeout(async () => {
      const found = await searchPlaces(trimmed);
      if (!cancelled) {
        setResults(found);
        setIsSearching(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleChoose = (place: PlaceSearchResult) => {
    if (editingOrigin) {
      onSetCustomOrigin(place);
      setEditingOrigin(false);
    } else {
      onSelectPlace(place);
    }
    setQuery('');
    setResults([]);
    setDropdownOpen(false);
  };

  return (
    <div
      ref={wrapperRef}
      className="fixed top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-30 flex flex-col gap-2 pointer-events-none"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        {/* Top Row on Mobile / Left Side on Tablet+ : Brand + Search Input */}
        <div className="flex items-center gap-2 flex-1 sm:max-w-xl min-w-0 pointer-events-auto">
          <button
            type="button"
            onClick={onGoHome}
            title="Back to TerraVista Home"
            className="flex items-center gap-2 px-2.5 md:px-3.5 py-2.5 rounded-2xl bg-slate-950/95 hover:bg-slate-900 border border-white/20 hover:border-sky-400/60 backdrop-blur-xl shadow-2xl shrink-0 transition text-left"
          >
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-400 to-emerald-400 flex items-center justify-center text-slate-950 shadow-lg shadow-sky-500/30">
              <Compass className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div className="hidden md:block">
              <div className="font-display font-bold text-sm leading-none tracking-tight text-white">
                TerraVista
              </div>
              <div className="text-[10px] text-sky-300/80 font-medium mt-0.5">
                3D Open Explorer
              </div>
            </div>
          </button>

          {/* Main Search Box */}
          <div className="relative flex-1 min-w-0">
            <div className="flex items-center gap-2 px-3 sm:px-3.5 py-2.5 rounded-2xl bg-slate-950/95 border border-white/20 focus-within:border-sky-400/80 backdrop-blur-xl shadow-2xl transition">
              {isSearching ? (
                <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
              ) : (
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <input
                type="text"
                value={query}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDropdownOpen(true);
                }}
                placeholder={
                  editingOrigin
                    ? 'Search starting city...'
                    : 'Search city or region (e.g. Himachal)...'
                }
                className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none min-w-0"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResults([]);
                  }}
                  className="p-0.5 text-slate-400 hover:text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Search Dropdown */}
            {dropdownOpen && (
              <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-slate-950/92 border border-white/15 backdrop-blur-2xl shadow-2xl overflow-hidden animate-fade-in">
                {editingOrigin && (
                  <div className="px-3.5 py-2 bg-emerald-500/15 border-b border-emerald-400/20 flex items-center justify-between text-xs text-emerald-300">
                    <span>Setting starting location for journey route</span>
                    <button
                      type="button"
                      onClick={() => setEditingOrigin(false)}
                      className="underline hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {query.trim().length >= 2 ? (
                  results.length > 0 ? (
                    <ul className="py-1.5 max-h-72 overflow-y-auto custom-scroll">
                      {results.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleChoose(item)}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/10 text-left transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <MapPin className="w-4 h-4 text-sky-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-white truncate">
                                  {item.name}
                                </div>
                                <div className="text-xs text-slate-400 truncate">
                                  {item.displayName}
                                </div>
                              </div>
                            </div>
                            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-slate-300 shrink-0">
                              {item.placeKind}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : !isSearching ? (
                    <div className="px-4 py-4 text-xs text-slate-400">
                      No destinations found for &ldquo;{query}&rdquo;. Try a city,
                      state, or country name.
                    </div>
                  ) : null
                ) : (
                  <div className="p-3 space-y-3">
                    {recentSearches.length > 0 && !editingOrigin && (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1 mb-1.5">
                          Recent Explorations
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {recentSearches.slice(0, 5).map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => handleChoose(r)}
                              className="px-2.5 py-1 rounded-full text-xs bg-white/10 hover:bg-sky-500/25 text-slate-200 hover:text-sky-200 transition"
                            >
                              {r.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1 mb-1.5">
                        Dream Destinations
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {FEATURED_DESTINATIONS.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => handleChoose(f)}
                            className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/5 hover:bg-sky-500/20 border border-white/5 hover:border-sky-400/30 text-left transition"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {f.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {f.country}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Second Row on Mobile / Right Side on Tablet+ : Visited + Origin + Saved */}
        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pointer-events-auto">
          <div className="flex items-center gap-2">
            {visitedCount > 0 && (
              <div
                title="Places you marked as Visited (stored locally in IndexedDB)"
                className="hidden xl:flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/35 backdrop-blur-xl text-xs font-semibold text-amber-200 shadow-xl"
              >
                <Award className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Explored: {visitedCount}{' '}
                  {visitedCount === 1 ? 'Place' : 'Places'}
                  {visitedCountriesCount > 0
                    ? ` · ${visitedCountriesCount} ${
                        visitedCountriesCount === 1 ? 'Country' : 'Countries'
                      }`
                    : ''}
                </span>
              </div>
            )}

            <div className="flex items-center rounded-2xl bg-slate-950/95 border border-white/20 backdrop-blur-xl shadow-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setEditingOrigin(true);
                  setDropdownOpen(true);
                }}
                title="Change starting city"
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs text-slate-200 hover:bg-white/10 transition"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-slate-400 hidden md:inline">From:</span>
                <span className="font-semibold max-w-[105px] truncate">
                  {origin.name.split(',')[0]}
                </span>
              </button>
              <button
                type="button"
                onClick={onDetectOrigin}
                title="Use my current browser location"
                className="px-2.5 py-2 border-l border-white/10 text-emerald-400 hover:bg-emerald-500/15 transition"
              >
                <Navigation className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenWishlist}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-2xl bg-slate-950/95 hover:bg-slate-900 border border-white/20 hover:border-sky-400/60 backdrop-blur-xl shadow-2xl text-xs font-semibold text-white transition"
          >
            <Bookmark className="w-3.5 h-3.5 text-sky-400" />
            <span>Saved</span>
            <span className="px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px]">
              {savedCount}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
