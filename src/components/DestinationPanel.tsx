import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Camera,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Cloud,
  Compass,
  ExternalLink,
  Eye,
  Flame,
  Footprints,
  Landmark,
  MapPin,
  Mountain,
  Plane,
  Share2,
  Sparkles,
  Sunrise,
  Sunset,
  Trees,
  Utensils,
  Wind,
  X,
} from 'lucide-react';
import type {
  ActivityCategory,
  DestinationIntel,
  JourneyInfo,
  PlaceSearchResult,
  TopSpot,
} from '../types/travel';
import { formatDistance, formatDuration, getWeatherLabel } from '../utils/geo';
import { inferDestinationMood } from '../utils/mood';
import { BlurImage } from './BlurImage';
import { PostcardMagazineModal } from './PostcardMagazineModal';
import { SeasonChart } from './SeasonChart';

interface DestinationPanelProps {
  place: PlaceSearchResult;
  intel: DestinationIntel | null;
  loading: boolean;
  journey: JourneyInfo | null;
  activeTripName: string;
  isSaved: boolean;
  isVisited: boolean;
  onToggleSave: () => void;
  onToggleVisited: () => void;
  onCopyShareLink: () => void;
  onToggleJourneyMode: (mode: 'arc' | 'road' | 'walk') => void;
  onSelectTopSpot: (spot: TopSpot) => void;
  onClose: () => void;
}

interface LightboxData {
  url: string;
  title: string;
  subtitle?: string;
}

const CATEGORY_META: Record<
  ActivityCategory,
  { label: string; color: string; Icon: React.FC<{ className?: string }> }
> = {
  adventure: {
    label: 'Adventure',
    color:
      'from-orange-500/25 to-rose-500/15 border-orange-400/30 text-orange-300',
    Icon: Flame,
  },
  nature: {
    label: 'Nature',
    color:
      'from-emerald-500/25 to-teal-500/15 border-emerald-400/30 text-emerald-300',
    Icon: Trees,
  },
  culture: {
    label: 'Culture',
    color:
      'from-violet-500/25 to-fuchsia-500/15 border-violet-400/30 text-violet-300',
    Icon: Landmark,
  },
  food: {
    label: 'Local Food',
    color:
      'from-amber-500/25 to-yellow-500/15 border-amber-400/30 text-amber-300',
    Icon: Utensils,
  },
  scenic: {
    label: 'Scenic',
    color: 'from-sky-500/25 to-cyan-500/15 border-sky-400/30 text-sky-300',
    Icon: Mountain,
  },
};

function formatLocalTime(timezone?: string): string | undefined {
  if (!timezone) return undefined;
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return undefined;
  }
}

export const DestinationPanel: React.FC<DestinationPanelProps> = ({
  place,
  intel,
  loading,
  journey,
  activeTripName,
  isSaved,
  isVisited,
  onToggleSave,
  onToggleVisited,
  onCopyShareLink,
  onToggleJourneyMode,
  onSelectTopSpot,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'spots' | 'activities'>(
    'overview'
  );
  const [visualMode, setVisualMode] = useState<'photos' | 'street'>('photos');
  const [photoIdx, setPhotoIdx] = useState(0);
  const [streetIdx, setStreetIdx] = useState(0);
  const [lightbox, setLightbox] = useState<LightboxData | null>(null);
  const [magazineOpen, setMagazineOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [sheetSnap, setSheetSnap] = useState<'peek' | 'half' | 'full'>('half');
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    setPhotoIdx(0);
    setStreetIdx(0);
    setVisualMode('photos');
    setActiveTab('overview');
    setMagazineOpen(false);
    setSheetSnap('half');
  }, [place.id]);

  const cycleSheetSnap = () => {
    setSheetSnap((prev) =>
      prev === 'peek' ? 'half' : prev === 'half' ? 'full' : 'peek'
    );
  };

  const handleSheetTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleSheetTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (Math.abs(deltaY) < 28) return;
    if (deltaY < 0) {
      // Swiped up -> expand
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : 'full'));
    } else {
      // Swiped down -> collapse
      setSheetSnap((prev) => (prev === 'full' ? 'half' : 'peek'));
    }
  };

  const mobileSheetHeightClass =
    sheetSnap === 'peek'
      ? 'h-[210px]'
      : sheetSnap === 'full'
        ? 'h-[86dvh]'
        : 'h-[54dvh]';

  const photos = intel?.photos ?? [];
  const streetPhotos = intel?.streetPhotos ?? [];
  const hasStreetView = streetPhotos.length > 0;
  const currentPhoto = photos[photoIdx];
  const currentStreet = streetPhotos[streetIdx];

  const mood = useMemo(
    () =>
      inferDestinationMood(
        intel?.famousFor ?? [],
        intel?.summary ?? place.name
      ),
    [intel?.famousFor, intel?.summary, place.name]
  );

  const localTimeLabel = useMemo(
    () => formatLocalTime(intel?.weather?.timezone),
    [intel?.weather?.timezone]
  );

  const handleShareClick = () => {
    onCopyShareLink();
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 2400);
  };

  return (
    <>
      <aside
        className={`fixed inset-x-0 bottom-0 ${mobileSheetHeightClass} md:inset-x-auto md:left-4 md:top-20 md:bottom-6 md:h-auto md:w-[368px] lg:w-[408px] z-20 flex flex-col rounded-t-3xl md:rounded-3xl bg-slate-950/[0.97] border-t md:border ${mood.borderGlow} backdrop-blur-2xl shadow-2xl overflow-hidden transition-[height] duration-300 ease-out animate-slide-up`}
      >
        {/* Mobile Swipeable Bottom Sheet Handle */}
        <div
          onTouchStart={handleSheetTouchStart}
          onTouchEnd={handleSheetTouchEnd}
          onClick={cycleSheetSnap}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') cycleSheetSnap();
          }}
          aria-label="Resize destination panel"
          className="md:hidden flex items-center justify-between px-4 py-2 bg-slate-950 border-b border-white/10 cursor-pointer shrink-0 select-none"
        >
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {sheetSnap === 'peek'
              ? 'Tap or swipe up for details'
              : sheetSnap === 'full'
                ? 'Tap or swipe down for map'
                : 'Swipe up/down to resize'}
          </span>
          <div className="w-10 h-1 rounded-full bg-white/25" />
          <span className="text-sky-400">
            {sheetSnap === 'full' ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </span>
        </div>

        {/* Hero Visual Gallery (Blur-Up Photos + Progressive KartaView Street View) */}
        <div className="relative h-36 sm:h-44 md:h-56 w-full bg-slate-900 shrink-0 overflow-hidden group">
          {visualMode === 'street' && currentStreet ? (
            <>
              <BlurImage
                src={currentStreet.thumbUrl}
                alt={`Street view in ${place.name}`}
                onClick={() =>
                  setLightbox({
                    url: currentStreet.fullUrl,
                    title: `${place.name} — Street-Level View`,
                    subtitle: [
                      currentStreet.capturedAt
                        ? `Captured ${currentStreet.capturedAt}`
                        : null,
                      typeof currentStreet.heading === 'number'
                        ? `Heading ${currentStreet.heading}°`
                        : null,
                      'Open Imagery via KartaView',
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  })
                }
                className="w-full h-full cursor-zoom-in"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/65 to-slate-950/40 pointer-events-none" />
            </>
          ) : currentPhoto ? (
            <>
              <BlurImage
                src={currentPhoto.thumbUrl}
                alt={currentPhoto.title}
                onClick={() =>
                  setLightbox({
                    url: currentPhoto.url,
                    title: currentPhoto.title,
                    subtitle: [currentPhoto.author, currentPhoto.license]
                      .filter(Boolean)
                      .join(' · '),
                  })
                }
                className="w-full h-full cursor-zoom-in"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-slate-950/35 pointer-events-none" />
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-sky-950 via-slate-900 to-indigo-950 text-slate-400">
              <Compass className="w-8 h-8 mb-2 text-sky-400/60 animate-pulse" />
              <span className="text-xs">
                {loading
                  ? 'Loading destination visuals...'
                  : 'Exploring 3D terrain view'}
              </span>
            </div>
          )}

          {/* Top Bar Over Photo */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-slate-950/75 border border-white/15 backdrop-blur-md ${mood.accentText}`}
              >
                {place.placeKind}
              </span>

              {hasStreetView && (
                <div className="flex items-center rounded-full bg-slate-950/80 border border-white/15 p-0.5 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => setVisualMode('photos')}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold transition ${
                      visualMode === 'photos'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Camera className="w-3 h-3" />
                    Photos
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisualMode('street')}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold transition ${
                      visualMode === 'street'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    Street View
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1">
              {intel && (
                <button
                  type="button"
                  onClick={() => setMagazineOpen(true)}
                  title="Open Postcard Magazine View"
                  className="p-2 rounded-full bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 backdrop-blur-md transition"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onToggleVisited}
                title={
                  isVisited
                    ? 'Marked as Visited (Gold pin on Globe)'
                    : 'Mark as Visited on 3D Globe'
                }
                className={`p-2 rounded-full backdrop-blur-md border transition ${
                  isVisited
                    ? 'bg-amber-400 text-slate-950 border-amber-200'
                    : 'bg-slate-950/75 text-white border-white/15 hover:bg-slate-900'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleShareClick}
                title="Copy shareable destination link"
                className="p-2 rounded-full bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 backdrop-blur-md transition"
              >
                {copiedShare ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onToggleSave}
                title={
                  isSaved
                    ? `Saved in "${activeTripName}"`
                    : `Save to "${activeTripName}"`
                }
                className={`p-2 rounded-full backdrop-blur-md border transition ${
                  isSaved
                    ? 'bg-sky-500 text-slate-950 border-sky-300'
                    : 'bg-slate-950/75 text-white border-white/15 hover:bg-slate-900'
                }`}
              >
                {isSaved ? (
                  <BookmarkCheck className="w-3.5 h-3.5" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                title="Close panel"
                className="p-2 rounded-full bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 backdrop-blur-md transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Photo / Street View Carousel Controls */}
          {visualMode === 'street' && streetPhotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setStreetIdx(
                    (i) => (i - 1 + streetPhotos.length) % streetPhotos.length
                  )
                }
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white border border-white/15 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setStreetIdx((i) => (i + 1) % streetPhotos.length)
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white border border-white/15 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-14 right-3 px-2 py-0.5 rounded-full bg-amber-500/85 text-slate-950 font-semibold text-[10px]">
                Street {streetIdx + 1} / {streetPhotos.length} · KartaView
              </div>
            </>
          )}

          {visualMode === 'photos' && photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)
                }
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-slate-950/65 hover:bg-slate-950 text-white border border-white/15 opacity-0 group-hover:opacity-100 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-slate-950/65 hover:bg-slate-950 text-white border border-white/15 opacity-0 group-hover:opacity-100 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-14 right-3 px-2 py-0.5 rounded-full bg-slate-950/75 text-[10px] text-slate-200 border border-white/10">
                {photoIdx + 1} / {photos.length} photos
              </div>
            </>
          )}

          {/* Destination Title Overlay */}
          <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <h1 className="font-display font-bold text-xl text-white leading-tight truncate drop-shadow">
                {place.name}
              </h1>
              <p className="text-xs text-slate-300 truncate mt-0.5">
                {place.displayName}
              </p>
            </div>
            {intel?.weather && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-white/15 backdrop-blur-md shrink-0">
                <Cloud className="w-4 h-4 text-sky-400" />
                <div className="text-right leading-none">
                  <div className="text-sm font-bold text-white">
                    {intel.weather.temperatureC}°C
                  </div>
                  <div className="text-[10px] text-slate-300 mt-0.5">
                    {intel.weather.weatherLabel}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Origin -> Destination Journey Strip (Fly / Road / Walk) */}
        {journey && (
          <div className="px-4 py-2.5 bg-sky-950/45 border-y border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
                From {journey.origin.name.split(',')[0]}
              </div>
              <div className="text-xs font-semibold text-white mt-0.5 flex items-center gap-2">
                <span>{formatDistance(journey.distanceKm)}</span>
                <span className="text-slate-500">•</span>
                {journey.activeMode === 'walk' && journey.estWalkHours ? (
                  <span className="text-purple-300">
                    ~{formatDuration(journey.estWalkHours)} walk
                  </span>
                ) : journey.activeMode === 'road' && journey.estDriveHours ? (
                  <span className="text-emerald-300">
                    ~{formatDuration(journey.estDriveHours)} drive
                  </span>
                ) : (
                  <span className="text-sky-300">
                    ~{formatDuration(journey.estFlightHours)} flight
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center rounded-xl bg-slate-950/85 border border-white/10 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleJourneyMode('arc')}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
                  journey.activeMode === 'arc'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Plane className="w-3 h-3" />
                Fly
              </button>
              {journey.roadCoords && (
                <button
                  type="button"
                  onClick={() => onToggleJourneyMode('road')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
                    journey.activeMode === 'road'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Car className="w-3 h-3" />
                  Road
                </button>
              )}
              {journey.walkCoords && (
                <button
                  type="button"
                  onClick={() => onToggleJourneyMode('walk')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
                    journey.activeMode === 'walk'
                      ? 'bg-purple-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Footprints className="w-3 h-3" />
                  Walk
                </button>
              )}
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="px-4 pt-3 pb-2 flex items-center gap-1.5 shrink-0">
          {(
            [
              { id: 'overview', label: 'Why Famous' },
              {
                id: 'spots',
                label: `Top Spots${intel?.topSpots.length ? ` (${intel.topSpots.length})` : ''}`,
              },
              {
                id: 'activities',
                label: `Activities${intel?.activities.length ? ` (${intel.activities.length})` : ''}`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-white/15 text-white border border-white/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Scrollable Tab Content */}
        <div className="flex-1 overflow-y-auto custom-scroll px-4 pb-4 pt-1 space-y-4">
          {loading ? (
            <div className="space-y-3 py-2 animate-pulse">
              <div className="flex gap-2">
                <div className="h-6 w-24 rounded-full bg-white/10" />
                <div className="h-6 w-28 rounded-full bg-white/10" />
                <div className="h-6 w-20 rounded-full bg-white/10" />
              </div>
              <div className="h-4 w-full rounded bg-white/10" />
              <div className="h-4 w-5/6 rounded bg-white/10" />
              <div className="h-4 w-4/6 rounded bg-white/10" />
              <div className="grid grid-cols-2 gap-2 pt-2">
                <div className="h-24 rounded-2xl bg-white/10" />
                <div className="h-24 rounded-2xl bg-white/10" />
              </div>
            </div>
          ) : !intel ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              Select a destination to load open-source travel intelligence.
            </div>
          ) : activeTab === 'overview' ? (
            <>
              {/* Live Local Time & Golden Hour Strip */}
              {(localTimeLabel || intel.weather?.sunset) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {localTimeLabel && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200">
                      <Clock className="w-3 h-3 text-sky-400" />
                      Local: <strong className="text-white">{localTimeLabel}</strong>
                    </span>
                  )}
                  {intel.weather?.sunrise && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-400/20 text-amber-200">
                      <Sunrise className="w-3 h-3 text-amber-400" />
                      {intel.weather.sunrise.slice(11, 16)}
                    </span>
                  )}
                  {intel.weather?.sunset && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/10 border border-orange-400/25 text-orange-200">
                      <Sunset className="w-3 h-3 text-orange-400" />
                      Sunset {intel.weather.sunset.slice(11, 16)}
                    </span>
                  )}
                </div>
              )}

              {/* Famous For Pills (Mood-Tinted) */}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Famous For
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {intel.famousFor.map((tag) => (
                    <span
                      key={tag}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium bg-gradient-to-r border ${mood.badgeGradient}`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Narrative Summary */}
              <div className="p-3.5 rounded-2xl bg-slate-900/95 border border-white/10 text-xs leading-relaxed text-slate-100">
                {intel.summary}
              </div>

              {/* 12-Month Best Time to Visit Visual Season Chart */}
              {intel.weather?.monthlyClimate && (
                <SeasonChart months={intel.weather.monthlyClimate} />
              )}

              {/* Live Weather & Elevation Box */}
              {intel.weather && (
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-slate-900/90 to-sky-950/40 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-white">
                      3-Day Forecast
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-300">
                      <span className="flex items-center gap-1">
                        <Wind className="w-3 h-3 text-sky-400" />
                        {intel.weather.windKmh} km/h
                      </span>
                      {typeof intel.weather.elevationM === 'number' && (
                        <span className="flex items-center gap-1">
                          <Mountain className="w-3 h-3 text-emerald-400" />
                          {intel.weather.elevationM.toLocaleString()} m
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {intel.weather.dailyForecast.map((day) => (
                      <div
                        key={day.date}
                        className="p-2 rounded-xl bg-white/5 text-center"
                      >
                        <div className="text-[10px] text-slate-400">
                          {new Date(day.date + 'T00:00:00').toLocaleDateString(
                            undefined,
                            { weekday: 'short' }
                          )}
                        </div>
                        <div className="text-xs font-bold text-white mt-0.5">
                          {day.maxC}° / {day.minC}°
                        </div>
                        <div className="text-[10px] text-sky-300 truncate mt-0.5">
                          {getWeatherLabel(day.weatherCode)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Photo Strip Preview */}
              {photos.length > 1 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Real Views ({photos.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setMagazineOpen(true)}
                      className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 transition"
                    >
                      Open Postcard View →
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {photos.slice(0, 8).map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setVisualMode('photos');
                          setPhotoIdx(idx);
                        }}
                        className={`relative h-14 rounded-xl overflow-hidden border transition ${
                          visualMode === 'photos' && idx === photoIdx
                            ? 'border-sky-400 ring-2 ring-sky-400/40'
                            : 'border-white/10 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <BlurImage
                          src={p.thumbUrl}
                          alt={p.title}
                          className="w-full h-full"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Open-Source Data Links */}
              <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400">
                {intel.wikiUrl && (
                  <a
                    href={intel.wikiUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 hover:text-sky-300 transition"
                  >
                    Wikipedia <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {intel.wikivoyageUrl && (
                  <a
                    href={intel.wikivoyageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 hover:text-sky-300 transition"
                  >
                    Wikivoyage Guide <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </>
          ) : activeTab === 'spots' ? (
            <div className="space-y-2.5">
              {intel.topSpots.length === 0 ? (
                <div className="text-xs text-slate-400 py-6 text-center">
                  No nearby curated spots found for this area yet. Try zooming
                  out or searching a broader region.
                </div>
              ) : (
                intel.topSpots.map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => onSelectTopSpot(spot)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-slate-900/95 hover:bg-slate-800 border border-white/15 hover:border-sky-400/50 text-left transition group"
                  >
                    {spot.thumbnailUrl ? (
                      <BlurImage
                        src={spot.thumbnailUrl}
                        alt={spot.name}
                        className="w-16 h-16 rounded-xl shrink-0 border border-white/10"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-slate-800 flex items-center justify-center shrink-0">
                        <MapPin className="w-5 h-5 text-sky-400" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white group-hover:text-sky-300 truncate transition">
                          {spot.name}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/25 shrink-0">
                          {spot.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 line-clamp-2 mt-1 leading-relaxed">
                        {spot.summary}
                      </p>
                      {typeof spot.distanceKm === 'number' && (
                        <div className="text-[10px] text-sky-300/80 mt-1 font-medium">
                          {formatDistance(spot.distanceKm)} from center · Click
                          to navigate
                        </div>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {intel.activities.length === 0 ? (
                <div className="text-xs text-slate-400 py-6 text-center">
                  No structured activities listed yet for this spot.
                </div>
              ) : (
                intel.activities.map((act) => {
                  const meta = CATEGORY_META[act.category];
                  const Icon = meta.Icon;
                  return (
                    <div
                      key={act.id}
                      className={`p-3.5 rounded-2xl bg-gradient-to-br border ${meta.color}`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <h3 className="text-sm font-semibold text-white truncate">
                            {act.title}
                          </h3>
                        </div>
                        <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-slate-950/50 shrink-0">
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200/90 leading-relaxed">
                        {act.description}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Full-Screen Editorial Postcard / Magazine Modal */}
      {intel && (
        <PostcardMagazineModal
          open={magazineOpen}
          intel={intel}
          localTimeLabel={localTimeLabel}
          copiedShare={copiedShare}
          onCopyShareLink={handleShareClick}
          onClose={() => setMagazineOpen(false)}
        />
      )}

      {/* Lightbox Modal for Full-Res Real Views & Street View */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xl flex items-center justify-center p-6 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full flex flex-col items-center gap-3"
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              className="absolute -top-10 right-0 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightbox.url}
              alt={lightbox.title}
              className="max-h-[78vh] w-auto rounded-2xl border border-white/15 shadow-2xl object-contain"
            />
            <div className="text-center text-xs text-slate-300">
              <div className="font-semibold text-white">{lightbox.title}</div>
              {lightbox.subtitle && (
                <div className="text-slate-400 mt-0.5">{lightbox.subtitle}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
