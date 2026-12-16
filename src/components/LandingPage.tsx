import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { searchPlaces } from '../services/openApis';
import type { PlaceSearchResult } from '../types/travel';

interface LandingPageProps {
  onLaunchGlobe: () => void;
  onExplorePlace: (place: PlaceSearchResult) => void;
}

interface SpotlightDestination {
  place: PlaceSearchResult;
  wikiSlug: string;
  vibe: string;
  famousFor: string;
  alt: string;
  fallbackGradient: string;
}

const TOP_SPOTLIGHT: SpotlightDestination[] = [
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
    vibe: 'Himalayan Valleys · Road Trips',
    famousFor: 'Snow peaks, Shimla, Manali, Spiti Valley & paragliding in Bir',
    alt: 'Snow peaks and pine valley in Himachal Pradesh',
    fallbackGradient: 'from-sky-950 via-slatepanel to-obsidian',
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
    wikiSlug: 'Oia,_Greece',
    vibe: 'Aegean Coast · Golden Sunsets',
    famousFor: 'Cliffside whitewashed villages, caldera views & blue domes',
    alt: 'Whitewashed cliffside village and blue domes in Santorini',
    fallbackGradient: 'from-amber-950 via-slatepanel to-obsidian',
  },
];

const BOTTOM_DESTINATIONS: SpotlightDestination[] = [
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
    wikiSlug: 'Kiyomizu-dera',
    vibe: 'Heritage · Temples & Gardens',
    famousFor: 'Ancient shrines, bamboo groves, lantern alleys & seasonal blooms',
    alt: 'Historic wooden temple in Kyoto',
    fallbackGradient: 'from-rose-950 via-slatepanel to-obsidian',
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
    vibe: 'Alpine Lakes · Scenic Rail',
    famousFor: 'Turquoise glacial lakes, Jungfrau peaks & alpine adventure',
    alt: 'Turquoise lake and Swiss Alps in Interlaken',
    fallbackGradient: 'from-emerald-950 via-slatepanel to-obsidian',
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
    vibe: 'Arctic · Glaciers & Aurora',
    famousFor: 'Geothermal lagoons, volcanic coastlines & northern lights',
    alt: 'Colorful rooftops and mountains in Reykjavik',
    fallbackGradient: 'from-cyan-950 via-slatepanel to-obsidian',
  },
  {
    place: {
      id: 'feat_banff',
      name: 'Banff',
      displayName: 'Banff, Canada',
      country: 'Canada',
      lat: 51.1784,
      lng: -115.5708,
      placeKind: 'city',
    },
    wikiSlug: 'Lake_Louise_(Alberta)',
    vibe: 'Rocky Mountains · National Park',
    famousFor: 'Emerald Lake Louise, alpine wildlife & dramatic mountain drives',
    alt: 'Emerald Lake Louise in Banff',
    fallbackGradient: 'from-teal-950 via-slatepanel to-obsidian',
  },
];

const FAQS = [
  {
    q: 'Is TerraVista free and do I need to create an account?',
    a: 'Yes, TerraVista is 100% free and requires zero sign-up or login. You can immediately explore the 3D globe, inspect destinations, and build multi-stop trips without sharing personal data.',
  },
  {
    q: 'How are my saved trips and visited places stored without a database?',
    a: "TerraVista uses your browser's built-in IndexedDB storage to save your multi-stop trips, personal notes, visited places, and destination caches privately on your device. You can also export or import JSON backups anytime.",
  },
  {
    q: 'Where do the photos, maps, routes, and travel guides come from?',
    a: 'TerraVista combines open-source and public travel datasets including MapLibre GL JS, OpenStreetMap, AWS Open Terrain elevation tiles, Wikipedia, Wikivoyage, Wikimedia Commons, OSRM routing, Open-Meteo weather, and KartaView street-level imagery.',
  },
  {
    q: 'Can I explore regions like Himachal Pradesh and plan road trips between towns?',
    a: 'Yes. Searching a region like Himachal Pradesh flies you into 3D Himalayan terrain, surfaces top spots like Shimla, Manali, Dharamshala, and Kullu, shows real road distances, elevation climb profiles, and lets you play a 3D Virtual Tour of your itinerary.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onLaunchGlobe,
  onExplorePlace,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [heroBgUrl, setHeroBgUrl] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Fetch live permanent Wikipedia/NASA scenic photos (zero expiring URLs)
  useEffect(() => {
    let cancelled = false;
    const allItems = [...TOP_SPOTLIGHT, ...BOTTOM_DESTINATIONS];

    fetch('https://en.wikipedia.org/api/rest_v1/page/summary/Earth_observation_satellite')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { originalimage?: { source: string }; thumbnail?: { source: string } } | null) => {
        if (!cancelled && d) {
          const url = d.originalimage?.source || d.thumbnail?.source;
          if (url) setHeroBgUrl(url);
        }
      })
      .catch(() => {});

    Promise.allSettled(
      allItems.map(async (item) => {
        const res = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${item.wikiSlug}`
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          thumbnail?: { source: string };
          originalimage?: { source: string };
        };
        const url = data.thumbnail?.source || data.originalimage?.source;
        return url ? { id: item.place.id, url } : null;
      })
    ).then((list) => {
      if (cancelled) return;
      const map: Record<string, string> = {};
      for (const entry of list) {
        if (entry.status === 'fulfilled' && entry.value) {
          map[entry.value.id] = entry.value.url;
        }
      }
      setThumbs(map);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const found = await searchPlaces(trimmed);
      if (!cancelled) {
        setResults(found);
        setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (results[0]) {
      onExplorePlace(results[0]);
    } else {
      onLaunchGlobe();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-obsidian text-ice font-body antialiased selection:bg-obsamber/25 selection:text-ice">
      {/* Header */}
      <header className="border-b border-borderline/80 bg-obsidian/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 py-4 flex items-center justify-between gap-6">
          <a href="#top" className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-slatecard border border-borderline text-glacial flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">
                explore
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline font-bold text-[16px] tracking-tight text-ice leading-none">
                TerraVista
              </span>
              <span className="font-mono text-[11px] text-dim mt-1">
                3D World Travel Explorer
              </span>
            </div>
          </a>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-8 text-[14px] font-medium text-mist"
          >
            <a
              href="#destinations"
              className="hover:text-ice transition-colors"
            >
              Destinations
            </a>
            <a href="#features" className="hover:text-ice transition-colors">
              Features
            </a>
            <a
              href="#how-it-works"
              className="hover:text-ice transition-colors"
            >
              How It Works
            </a>
            <a href="#faq" className="hover:text-ice transition-colors">
              FAQ
            </a>
          </nav>

          <button
            type="button"
            onClick={onLaunchGlobe}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-obsamber hover:bg-obsamber-hover text-obsidian text-[14px] font-semibold transition-colors shrink-0 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">
              public
            </span>
            <span>Launch 3D Globe</span>
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Cinematic Full-Bleed Horizon Hero */}
        <section className="relative overflow-hidden border-b border-borderline bg-obsidian starfield-bg">
          {heroBgUrl && (
            <img
              src={heroBgUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-30"
            />
          )}
          {/* Glowing Curved Earth Atmospheric Horizon Arc */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[420px] left-1/2 -translate-x-1/2 w-[1600px] h-[640px] rounded-[100%] border-t-2 border-glacial/45 bg-gradient-to-b from-glacial/20 via-obsidian/85 to-obsidian shadow-[0_-40px_120px_rgba(86,194,232,0.22)]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-obsidian/80 via-obsidian/65 to-obsidian" />

          <div className="relative max-w-7xl mx-auto px-6 lg:px-10 pt-20 pb-16 lg:pt-28 lg:pb-24">
            <div className="max-w-3xl flex flex-col gap-6">
              <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-slatecard/90 border border-borderline text-glacial font-mono text-[12px]">
                <span className="material-symbols-outlined text-[15px]">
                  auto_awesome
                </span>
                <span>100% Free · Zero Login · Private Local IndexedDB</span>
              </div>

              <h1 className="font-headline text-[42px] sm:text-[62px] font-bold leading-tight tracking-tight text-ice text-balance">
                Explore the World in{' '}
                <span className="text-glacial">Living 3D</span> — Before You
                Pack.
              </h1>

              <p className="text-[16px] sm:text-[17px] leading-relaxed text-mist max-w-2xl text-pretty">
                Fly from your doorstep across a real 3D Earth globe into
                mountain valleys and iconic cities. See real photography,
                discover why every spot is famous, check seasonal weather, and
                plan private multi-stop trips right in your browser.
              </p>

              {/* Unified Search + Action Bar */}
              <div
                ref={searchBoxRef}
                className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2"
              >
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex-1 flex items-center bg-slatepanel/95 border border-borderline rounded-xl p-1.5 focus-within:border-glacial transition-colors"
                >
                  {searching ? (
                    <Loader2 className="w-5 h-5 text-glacial animate-spin ml-3 mr-2 shrink-0" />
                  ) : (
                    <span className="material-symbols-outlined text-dim pl-3 pr-2 text-[20px]">
                      search
                    </span>
                  )}
                  <input
                    type="text"
                    value={query}
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setDropdownOpen(true);
                    }}
                    aria-label="Search any city or travel region"
                    placeholder="Where do you dream of going? Try Himachal Pradesh, Kyoto..."
                    className="w-full bg-transparent border-0 text-[14px] text-ice placeholder:text-dim focus:outline-none focus:ring-0 py-2"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-glacial text-obsidian text-[14px] font-semibold hover:bg-ice transition-colors shrink-0"
                  >
                    Explore
                  </button>
                </form>

                {/* Live Autocomplete Dropdown */}
                {dropdownOpen && query.trim().length >= 2 && (
                  <div className="absolute left-0 right-0 top-full mt-2 z-30 rounded-xl bg-slatepanel border border-borderline shadow-2xl overflow-hidden">
                    {results.length > 0 ? (
                      <ul className="py-1.5 max-h-64 overflow-y-auto custom-scroll">
                        {results.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => onExplorePlace(item)}
                              className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slatecard text-left transition-colors"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <MapPin className="w-4 h-4 text-glacial shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-ice truncate">
                                    {item.name}
                                  </div>
                                  <div className="text-xs text-dim truncate">
                                    {item.displayName}
                                  </div>
                                </div>
                              </div>
                              <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-obsidian border border-borderline text-mist shrink-0">
                                {item.placeKind}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : !searching ? (
                      <div className="px-4 py-3 text-xs text-dim">
                        No destinations found for &ldquo;{query}&rdquo;. Try a
                        city, state, or country name.
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={onLaunchGlobe}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-obsamber hover:bg-obsamber-hover text-obsidian text-[15px] font-semibold transition-colors"
                >
                  <span className="material-symbols-outlined text-[19px]">
                    public
                  </span>
                  <span>Launch Interactive 3D Globe</span>
                  <span className="material-symbols-outlined text-[18px]">
                    arrow_forward
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onExplorePlace(TOP_SPOTLIGHT[0].place)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slatecard/90 border border-borderline text-ice text-[15px] font-medium hover:border-glacial transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px] text-glacial">
                    landscape
                  </span>
                  <span>Fly to Himachal Pradesh Demo</span>
                </button>
              </div>
            </div>

            {/* Telemetry Strip */}
            <div className="mt-14 pt-6 border-t border-borderline/80 grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px] text-mist">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[18px] text-glacial">
                  verified_user
                </span>
                <span>Zero tracking &amp; zero accounts</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[18px] text-glacial">
                  database
                </span>
                <span>Saved locally in IndexedDB</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[18px] text-obsamber">
                  layers
                </span>
                <span>100% Open-Source Data Stack</span>
              </div>
            </div>
          </div>
        </section>

        {/* Destinations Bento Spotlight */}
        <section
          id="destinations"
          className="max-w-7xl mx-auto px-6 lg:px-10 py-16 lg:py-20 border-b border-borderline"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl">
              <p className="font-mono text-[12px] uppercase tracking-widest text-glacial mb-2">
                Visual Discovery
              </p>
              <h2 className="font-headline text-[34px] sm:text-[42px] font-bold leading-tight text-ice text-balance">
                Start with an Iconic 3D Destination
              </h2>
              <p className="text-[15px] text-mist mt-2.5 leading-relaxed text-pretty">
                Click any destination below to fly across the globe, inspect its
                real terrain and top spots, and discover the best months to go.
              </p>
            </div>
            <button
              type="button"
              onClick={onLaunchGlobe}
              className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-glacial hover:text-ice transition-colors shrink-0 self-start md:self-auto"
            >
              <span>Browse full world map</span>
              <span className="material-symbols-outlined text-[18px]">
                north_east
              </span>
            </button>
          </div>

          {/* Top Spotlight Pair (Himachal Pradesh + Santorini) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
            {TOP_SPOTLIGHT.map((item) => (
              <article
                key={item.place.id}
                onClick={() => onExplorePlace(item.place)}
                className={`lg:col-span-6 relative rounded-2xl overflow-hidden border border-borderline hover:border-glacial/60 bg-gradient-to-br ${item.fallbackGradient} min-h-[340px] flex items-end group cursor-pointer transition-colors`}
              >
                {thumbs[item.place.id] && (
                  <img
                    src={thumbs[item.place.id]}
                    alt={item.alt}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/55 to-transparent" />
                <div className="relative p-6 w-full flex flex-col gap-2.5">
                  <span className="self-start font-mono text-[11px] px-2.5 py-1 rounded-md bg-obsidian/80 border border-borderline text-glacial">
                    {item.vibe}
                  </span>
                  <h3 className="font-headline text-[28px] font-bold text-ice">
                    {item.place.name}
                  </h3>
                  <p className="text-[14px] text-mist max-w-md">
                    {item.famousFor}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplorePlace(item.place);
                    }}
                    className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-obsamber hover:text-obsamber-hover pt-1 self-start transition-colors"
                  >
                    <span>Fly here in 3D</span>
                    <span className="material-symbols-outlined text-[17px] group-hover:translate-x-1 transition-transform">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          {/* Bottom 4-Column Row (Kyoto, Interlaken, Reykjavik, Banff) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {BOTTOM_DESTINATIONS.map((item) => (
              <article
                key={item.place.id}
                onClick={() => onExplorePlace(item.place)}
                className="bg-slatepanel border border-borderline rounded-2xl overflow-hidden flex flex-col h-full hover:border-glacial/60 transition-colors group cursor-pointer"
              >
                <div
                  className={`overflow-hidden h-40 w-full bg-gradient-to-br ${item.fallbackGradient}`}
                >
                  {thumbs[item.place.id] && (
                    <img
                      src={thumbs[item.place.id]}
                      alt={item.alt}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <span className="font-mono text-[11px] text-dim">
                      {item.vibe}
                    </span>
                    <h3 className="font-headline text-[20px] font-bold text-ice mt-1">
                      {item.place.name}
                    </h3>
                    <p className="text-[13px] text-mist mt-1.5 leading-relaxed">
                      {item.famousFor}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplorePlace(item.place);
                    }}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-obsamber hover:text-obsamber-hover self-start transition-colors"
                  >
                    <span>Fly here in 3D</span>
                    <span className="material-symbols-outlined text-[16px] group-hover:translate-x-1 transition-transform">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Varied-Span Capability Bento */}
        <section
          id="features"
          className="max-w-7xl mx-auto px-6 lg:px-10 py-16 lg:py-24 border-b border-borderline"
        >
          <div className="max-w-2xl mb-12">
            <p className="font-mono text-[12px] uppercase tracking-widest text-obsamber mb-2">
              Built for Real Travellers
            </p>
            <h2 className="font-headline text-[34px] sm:text-[42px] font-bold leading-tight text-ice text-balance">
              Everything You Need to Feel a Destination Before You Go
            </h2>
            <p className="text-[15px] text-mist mt-3 leading-relaxed text-pretty">
              No hotel spam, no paywalls, and no account pop-ups—just spatial
              clarity, real photography, and effortless local planning.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-slatepanel border border-borderline rounded-2xl p-7 flex flex-col justify-between gap-5">
              <div className="w-11 h-11 rounded-xl bg-slatecard border border-borderline text-glacial flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">
                  terrain
                </span>
              </div>
              <div>
                <h3 className="font-headline text-[22px] font-bold text-ice">
                  3D World Globe &amp; Mountain Terrain
                </h3>
                <p className="text-[15px] text-mist mt-2 leading-relaxed max-w-xl">
                  Glide seamlessly from a rotating 3D Earth straight into real
                  elevation terrain—tilt, orbit 360°, and switch between crisp
                  Satellite imagery and Explorer maps.
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 bg-slatepanel border border-borderline rounded-2xl p-7 flex flex-col justify-between gap-5">
              <div className="w-11 h-11 rounded-xl bg-slatecard border border-borderline text-obsamber flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">
                  photo_library
                </span>
              </div>
              <div>
                <h3 className="font-headline text-[22px] font-bold text-ice">
                  Real Destination Views &amp; Postcard Mode
                </h3>
                <p className="text-[15px] text-mist mt-2 leading-relaxed">
                  See what every city actually looks like with curated Wikimedia
                  photo galleries, full-screen Editorial Magazine view, and open
                  KartaView street-level imagery.
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 bg-slatepanel border border-borderline rounded-2xl p-7 flex flex-col justify-between gap-5">
              <div className="w-11 h-11 rounded-xl bg-slatecard border border-borderline text-glacial flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">
                  route
                </span>
              </div>
              <div>
                <h3 className="font-headline text-[22px] font-bold text-ice">
                  Animated Journeys &amp; Elevation Profiles
                </h3>
                <p className="text-[15px] text-mist mt-2 leading-relaxed">
                  Visualize your journey from home to destination with animated
                  flight arcs, real OSRM driving &amp; walking paths, leg times,
                  and mountain climb elevation curves.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 bg-slatepanel border border-borderline rounded-2xl p-7 flex flex-col justify-between gap-5">
              <div className="w-11 h-11 rounded-xl bg-slatecard border border-borderline text-obsamber flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">
                  calendar_month
                </span>
              </div>
              <div>
                <h3 className="font-headline text-[22px] font-bold text-ice">
                  Why It’s Famous &amp; 12-Month Season Chart
                </h3>
                <p className="text-[15px] text-mist mt-2 leading-relaxed max-w-xl">
                  Skip walls of text. Get instant Famous For highlights, visual
                  activity cards, live local time, Golden Hour sunset, and a
                  12-month Best Time to Visit chart.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 bg-slatepanel border border-borderline rounded-2xl p-7 flex flex-col justify-between gap-5">
              <div className="w-11 h-11 rounded-xl bg-slatecard border border-borderline text-glacial flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">
                  database
                </span>
              </div>
              <div>
                <h3 className="font-headline text-[22px] font-bold text-ice">
                  Private Multi-Trip Planner in IndexedDB
                </h3>
                <p className="text-[15px] text-mist mt-2 leading-relaxed text-balance">
                  Pin dream stops, create multiple trips, drag-to-reorder
                  routes, jot down private notes, and launch a 3D Virtual
                  Tour—saved 100% locally with zero login.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 bg-slatepanel border border-borderline rounded-2xl p-7 flex flex-col justify-between gap-5">
              <div className="w-11 h-11 rounded-xl bg-slatecard border border-borderline text-obsamber flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">
                  share
                </span>
              </div>
              <div>
                <h3 className="font-headline text-[22px] font-bold text-ice">
                  Downloadable PNG Postcards &amp; Share Links
                </h3>
                <p className="text-[15px] text-mist mt-2 leading-relaxed">
                  Export any trip as a gorgeous 1200×675 travel postcard PNG,
                  back up via JSON, mark Visited gold pins on your globe, or
                  share zero-backend trip URLs.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="max-w-7xl mx-auto px-6 lg:px-10 py-16 lg:py-20 border-b border-borderline"
        >
          <div className="max-w-2xl mb-10">
            <p className="font-mono text-[12px] uppercase tracking-widest text-glacial mb-2">
              Simple 3-Step Flow
            </p>
            <h2 className="font-headline text-[32px] sm:text-[38px] font-bold leading-tight text-ice">
              From Daydream to Mapped Trip in Seconds
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                step: '01',
                title: 'Search Any City or Region',
                body: 'Type a region like Himachal Pradesh or a city like Kyoto. TerraVista draws your live journey arc or road route from your starting city.',
              },
              {
                step: '02',
                title: 'Explore Real 3D Views & Spots',
                body: 'Tilt into 3D mountain terrain, browse real Wikimedia & KartaView photos, read why it’s famous, and hop effortlessly between nearby top attractions.',
              },
              {
                step: '03',
                title: 'Save Locally & Share',
                body: 'Pin stops into your private IndexedDB Trip Planner, view elevation climbs, run a 3D Virtual Tour, or download a shareable PNG Trip Postcard.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="bg-slatepanel border border-borderline rounded-2xl p-6 flex flex-col gap-3"
              >
                <span className="font-mono text-[13px] font-semibold text-obsamber">
                  {item.step}
                </span>
                <h3 className="font-headline text-[19px] font-bold text-ice">
                  {item.title}
                </h3>
                <p className="text-[14px] text-mist leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* SEO FAQ Accordion */}
        <section
          id="faq"
          className="max-w-4xl mx-auto px-6 lg:px-10 py-16 lg:py-20"
        >
          <div className="mb-10">
            <p className="font-mono text-[12px] uppercase tracking-widest text-obsamber mb-2">
              Frequently Asked Questions
            </p>
            <h2 className="font-headline text-[32px] sm:text-[38px] font-bold leading-tight text-ice">
              Everything About TerraVista
            </h2>
          </div>

          <div className="space-y-3">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-xl bg-slatepanel border border-borderline overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left"
                  >
                    <h3 className="font-headline font-semibold text-[15px] text-ice">
                      {faq.q}
                    </h3>
                    <span
                      className={`material-symbols-outlined text-[20px] text-glacial transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    >
                      expand_more
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-2 border-t border-borderline/60 text-[14px] text-mist leading-relaxed">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-borderline bg-slatepanel">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px] text-mist">
          <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start">
            <span className="font-headline font-bold text-ice">TerraVista</span>
            <span>·</span>
            <span>100% Free · Zero Login · Private Local IndexedDB</span>
          </div>
          <div className="flex items-center gap-6">
            <a
              href="#destinations"
              className="hover:text-ice transition-colors"
            >
              Destinations
            </a>
            <a href="#features" className="hover:text-ice transition-colors">
              Features
            </a>
            <button
              type="button"
              onClick={onLaunchGlobe}
              className="hover:text-ice transition-colors"
            >
              Launch 3D Globe
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
