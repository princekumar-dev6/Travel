import { useCallback, useEffect, useMemo, useState } from 'react';
import { DestinationPanel } from './components/DestinationPanel';
import { LandingPage } from './components/LandingPage';
import { LandingShowcase } from './components/LandingShowcase';
import { NearbyStrip } from './components/NearbyStrip';
import { SearchBar } from './components/SearchBar';
import { TripPlannerDrawer } from './components/TripPlannerDrawer';
import { WorldMap3D } from './components/WorldMap3D';
import {
  addRecentSearch,
  addTripExpense,
  createTrip,
  deleteTrip,
  deleteTripExpense,
  ensureDefaultTrip,
  exportAllTripsPayload,
  getExpensesForTrip,
  getStopsForTrip,
  getUserPreferences,
  getVisitedPlaces,
  importTripsFromJson,
  reorderTripStops,
  saveUserPreferences,
  toggleStopInTrip,
  toggleVisitedPlace,
  updateStopNotes,
  updateStopSchedule,
  updateTripBudget,
} from './db/terravistaDb';
import {
  fetchMultiStopTripRoute,
  fetchRoadRoute,
  getDestinationIntel,
  reverseGeocodeCity,
} from './services/openApis';
import type {
  DestinationIntel,
  ExpenseCategory,
  JourneyInfo,
  MapStyleMode,
  MultiStopRouteOverlay,
  OriginLocation,
  PlaceSearchResult,
  StopTimeSlot,
  TopSpot,
  TransportHub,
  TripCollection,
  TripExpense,
  TripStop,
  VisitedPlaceRecord,
} from './types/travel';
import {
  buildGreatCircleArc,
  estimateFlightHours,
  haversineKm,
} from './utils/geo';
import {
  buildPlaceShareUrl,
  buildTripShareUrl,
  parseInitialShareHash,
} from './utils/shareLink';
import { updatePageSeo } from './utils/seo';

const DEFAULT_ORIGIN: OriginLocation = {
  name: 'New Delhi, India',
  lat: 28.6139,
  lng: 77.209,
  isAutoDetected: false,
};

export function App() {
  const [viewMode, setViewMode] = useState<'landing' | 'explorer'>(() =>
    parseInitialShareHash() ? 'explorer' : 'landing'
  );
  const [mapStyle, setMapStyle] = useState<MapStyleMode>('satellite3d');
  const [origin, setOrigin] = useState<OriginLocation>(DEFAULT_ORIGIN);
  const [recentSearches, setRecentSearches] = useState<PlaceSearchResult[]>([]);

  // Multi-Trip & Visited Scratch Globe IndexedDB state
  const [trips, setTrips] = useState<TripCollection[]>([]);
  const [activeTripId, setActiveTripId] = useState<string>('trip_default');
  const [activeTripStops, setActiveTripStops] = useState<TripStop[]>([]);
  const [activeTripExpenses, setActiveTripExpenses] = useState<TripExpense[]>(
    []
  );
  const [visitedPlaces, setVisitedPlaces] = useState<VisitedPlaceRecord[]>([]);
  const [plannerOpen, setPlannerOpen] = useState(false);

  // Multi-stop Trip Route & Virtual Tour
  const [activeTripRoute, setActiveTripRoute] =
    useState<MultiStopRouteOverlay | null>(null);
  const [loadingTripRoute, setLoadingTripRoute] = useState(false);
  const [isTourPlaying, setIsTourPlaying] = useState(false);
  const [tourStopIndex, setTourStopIndex] = useState(0);

  // Selected Destination & Journey state
  const [selectedPlace, setSelectedPlace] = useState<PlaceSearchResult | null>(
    null
  );
  const [intel, setIntel] = useState<DestinationIntel | null>(null);
  const [loadingIntel, setLoadingIntel] = useState(false);
  const [journey, setJourney] = useState<JourneyInfo | null>(null);
  const [activeSpotId, setActiveSpotId] = useState<string | null>(null);

  const hydrateTrips = useCallback(async (preferredTripId?: string) => {
    const allTrips = await ensureDefaultTrip();
    setTrips(allTrips);
    const chosenId =
      preferredTripId && allTrips.some((t) => t.id === preferredTripId)
        ? preferredTripId
        : allTrips[0].id;
    setActiveTripId(chosenId);
    const [stops, expenses] = await Promise.all([
      getStopsForTrip(chosenId),
      getExpensesForTrip(chosenId),
    ]);
    setActiveTripStops(stops);
    setActiveTripExpenses(expenses);
    return { allTrips, chosenId, stops };
  }, []);

  const explorePlace = useCallback(
    async (place: PlaceSearchResult, fromOrigin: OriginLocation) => {
      setIsTourPlaying(false);
      setSelectedPlace(place);
      setLoadingIntel(true);
      setIntel(null);

      const distKm = haversineKm(fromOrigin, place);
      const arcCoords = buildGreatCircleArc(fromOrigin, place);
      const baseJourney: JourneyInfo = {
        origin: fromOrigin,
        destination: place,
        distanceKm: distKm,
        estFlightHours: estimateFlightHours(distKm),
        arcCoords,
        activeMode: 'arc',
      };
      setJourney(baseJourney);

      addRecentSearch(place).then(async () => {
        const prefs = await getUserPreferences();
        setRecentSearches(prefs.recentSearches);
      });

      const [intelData, roadRoute, walkRoute] = await Promise.all([
        getDestinationIntel(place),
        fetchRoadRoute(fromOrigin, place, 'driving'),
        distKm <= 25
          ? fetchRoadRoute(fromOrigin, place, 'foot')
          : Promise.resolve(null),
      ]);

      setIntel(intelData);
      setLoadingIntel(false);

      if (roadRoute || walkRoute) {
        setJourney((prev) => {
          if (!prev || prev.destination.id !== place.id) return prev;
          const nextMode =
            walkRoute && walkRoute.distanceKm < 3
              ? 'walk'
              : roadRoute && roadRoute.distanceKm < 1200
                ? 'road'
                : 'arc';
          return {
            ...prev,
            distanceKm:
              roadRoute?.distanceKm ?? walkRoute?.distanceKm ?? prev.distanceKm,
            estDriveHours: roadRoute?.durationHours,
            estWalkHours: walkRoute?.durationHours,
            roadCoords: roadRoute?.coords,
            walkCoords: walkRoute?.coords,
            activeMode: nextMode,
          };
        });
      }
    },
    []
  );

  // Hydrate preferences, trips, visited places & optional shared URL hash
  useEffect(() => {
    (async () => {
      const [prefs, visited] = await Promise.all([
        getUserPreferences(),
        getVisitedPlaces(),
      ]);
      const resolvedOrigin = prefs.originLocation ?? DEFAULT_ORIGIN;
      setOrigin(resolvedOrigin);
      if (prefs.mapStyle) setMapStyle(prefs.mapStyle);
      setRecentSearches(prefs.recentSearches ?? []);
      setVisitedPlaces(visited);
      await hydrateTrips(prefs.activeTripId);

      // Check zero-backend shareable URL hash (#place=... or #trip=...)
      const shared = parseInitialShareHash();
      if (shared?.kind === 'place') {
        setViewMode('explorer');
        explorePlace(shared.place, resolvedOrigin);
      } else if (shared?.kind === 'trip') {
        setViewMode('explorer');
        const newTrip = await createTrip(shared.tripName);
        for (const s of shared.stops) {
          await toggleStopInTrip(newTrip.id, {
            placeId: `sh_${s.n.toLowerCase().replace(/\W+/g, '_')}`,
            name: s.n,
            region: s.r,
            lat: s.lat,
            lng: s.lng,
          });
        }
        const { stops } = await hydrateTrips(newTrip.id);
        if (stops.length >= 2) {
          const route = await fetchMultiStopTripRoute(
            newTrip.id,
            newTrip.name,
            stops
          );
          setActiveTripRoute(route);
        }
        setPlannerOpen(true);
        window.history.replaceState(null, '', window.location.pathname);
      }
    })();
  }, [hydrateTrips, explorePlace]);

  // Dynamic SEO title & meta description per active destination
  useEffect(() => {
    if (viewMode === 'landing' || !selectedPlace) {
      updatePageSeo();
      return;
    }
    updatePageSeo({
      placeName: selectedPlace.name,
      displayName: selectedPlace.displayName,
      summary: intel?.summary,
    });
  }, [viewMode, selectedPlace, intel?.summary]);

  // Virtual Tour Auto-Play timer
  useEffect(() => {
    if (!isTourPlaying || activeTripStops.length === 0) return;

    const timer = window.setInterval(() => {
      setTourStopIndex((prev) => (prev + 1) % activeTripStops.length);
    }, 4500);

    return () => window.clearInterval(timer);
  }, [isTourPlaying, activeTripStops.length]);

  const handleChangeMapStyle = (mode: MapStyleMode) => {
    setMapStyle(mode);
    saveUserPreferences({ mapStyle: mode });
  };

  const handleDetectOrigin = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const cityName = await reverseGeocodeCity(lat, lng);
        const nextOrigin: OriginLocation = {
          name: cityName,
          lat,
          lng,
          isAutoDetected: true,
        };
        setOrigin(nextOrigin);
        await saveUserPreferences({ originLocation: nextOrigin });
      },
      () => {},
      { enableHighAccuracy: false, timeout: 6000 }
    );
  };

  const handleSetCustomOrigin = async (place: PlaceSearchResult) => {
    const nextOrigin: OriginLocation = {
      name: place.displayName,
      lat: place.lat,
      lng: place.lng,
      isAutoDetected: false,
    };
    setOrigin(nextOrigin);
    await saveUserPreferences({ originLocation: nextOrigin });
  };

  const handleSelectPlace = useCallback(
    (place: PlaceSearchResult) => {
      setActiveSpotId(null);
      explorePlace(place, origin);
    },
    [explorePlace, origin]
  );

  const handleSelectTopSpot = useCallback(
    (spot: TopSpot) => {
      setActiveSpotId(spot.id);
      const nextOrigin: OriginLocation = selectedPlace
        ? {
            name: selectedPlace.name,
            lat: selectedPlace.lat,
            lng: selectedPlace.lng,
            isAutoDetected: false,
          }
        : origin;

      const spotAsPlace: PlaceSearchResult = {
        id: spot.id,
        name: spot.name,
        displayName: selectedPlace
          ? `${spot.name}, ${selectedPlace.name}`
          : spot.name,
        country: selectedPlace?.country,
        lat: spot.lat,
        lng: spot.lng,
        placeKind: 'city',
      };
      explorePlace(spotAsPlace, nextOrigin);
    },
    [explorePlace, origin, selectedPlace]
  );

  // Trip Planner & Visited Scratch Globe Actions
  const handleSelectTrip = async (tripId: string) => {
    setIsTourPlaying(false);
    setActiveTripId(tripId);
    saveUserPreferences({ activeTripId: tripId });
    const [stops, expenses] = await Promise.all([
      getStopsForTrip(tripId),
      getExpensesForTrip(tripId),
    ]);
    setActiveTripStops(stops);
    setActiveTripExpenses(expenses);
  };

  const handleCreateTrip = async (name: string) => {
    const newTrip = await createTrip(name);
    await hydrateTrips(newTrip.id);
    saveUserPreferences({ activeTripId: newTrip.id });
  };

  const handleDeleteTrip = async (tripId: string) => {
    setIsTourPlaying(false);
    if (activeTripRoute?.tripId === tripId) setActiveTripRoute(null);
    const remaining = await deleteTrip(tripId);
    await hydrateTrips(remaining[0]?.id);
  };

  const handleToggleSave = async () => {
    if (!selectedPlace) return;
    const { stops } = await toggleStopInTrip(activeTripId, {
      placeId: selectedPlace.id,
      name: selectedPlace.name,
      region: selectedPlace.displayName,
      lat: selectedPlace.lat,
      lng: selectedPlace.lng,
      thumbnailUrl: intel?.heroImage,
      summary: intel?.summary,
    });
    setActiveTripStops(stops);
  };

  const handleToggleVisited = async () => {
    if (!selectedPlace) return;
    const { all } = await toggleVisitedPlace({
      placeId: selectedPlace.id,
      name: selectedPlace.name,
      country: selectedPlace.country,
      lat: selectedPlace.lat,
      lng: selectedPlace.lng,
    });
    setVisitedPlaces(all);
  };

  const handleRemoveStop = async (stop: TripStop) => {
    const { stops } = await toggleStopInTrip(activeTripId, {
      placeId: stop.placeId,
      name: stop.name,
      region: stop.region,
      lat: stop.lat,
      lng: stop.lng,
      thumbnailUrl: stop.thumbnailUrl,
      summary: stop.summary,
    });
    setActiveTripStops(stops);
    if (stops.length < 2 && activeTripRoute?.tripId === activeTripId) {
      setActiveTripRoute(null);
      setIsTourPlaying(false);
    }
  };

  const handleReorderStops = async (orderedIds: string[]) => {
    const updated = await reorderTripStops(activeTripId, orderedIds);
    setActiveTripStops(updated);
    if (activeTripRoute?.tripId === activeTripId && updated.length >= 2) {
      const tripName =
        trips.find((t) => t.id === activeTripId)?.name || 'My Trip';
      const recomputed = await fetchMultiStopTripRoute(
        activeTripId,
        tripName,
        updated
      );
      setActiveTripRoute(recomputed);
    }
  };

  const handleUpdateNotes = async (stopId: string, notes: string) => {
    await updateStopNotes(stopId, notes);
    const stops = await getStopsForTrip(activeTripId);
    setActiveTripStops(stops);
  };

  const handleUpdateStopSchedule = async (
    stopId: string,
    patch: { dayNumber?: number; timeSlot?: StopTimeSlot }
  ) => {
    await updateStopSchedule(stopId, patch);
    const stops = await getStopsForTrip(activeTripId);
    setActiveTripStops(stops);
  };

  const handleUpdateTripBudget = async (patch: {
    budgetLimit?: number;
    currency?: string;
  }) => {
    await updateTripBudget(activeTripId, patch);
    const allTrips = await ensureDefaultTrip();
    setTrips(allTrips);
  };

  const handleAddExpense = async (data: {
    title: string;
    amount: number;
    category: ExpenseCategory;
  }) => {
    const updated = await addTripExpense(activeTripId, data);
    setActiveTripExpenses(updated);
  };

  const handleDeleteExpense = async (expenseId: string) => {
    const updated = await deleteTripExpense(activeTripId, expenseId);
    setActiveTripExpenses(updated);
  };

  const handleFlyToHub = (hub: TransportHub) => {
    handleSelectPlace({
      id: hub.id,
      name: hub.name,
      displayName: hub.code ? `${hub.name} (${hub.code})` : hub.name,
      lat: hub.lat,
      lng: hub.lng,
      placeKind: 'landmark',
    });
  };

  const handleVisualizeTripRoute = async () => {
    if (activeTripStops.length < 2) return;
    setLoadingTripRoute(true);
    const tripName =
      trips.find((t) => t.id === activeTripId)?.name || 'My Trip';
    const route = await fetchMultiStopTripRoute(
      activeTripId,
      tripName,
      activeTripStops
    );
    setActiveTripRoute(route);
    setLoadingTripRoute(false);
    setSelectedPlace(null);
    setJourney(null);
  };

  const handleToggleVirtualTour = async () => {
    if (isTourPlaying) {
      setIsTourPlaying(false);
      return;
    }
    if (activeTripStops.length < 2) return;
    if (activeTripRoute?.tripId !== activeTripId) {
      await handleVisualizeTripRoute();
    }
    setTourStopIndex(0);
    setIsTourPlaying(true);
    setPlannerOpen(false);
  };

  const handleExportAllTrips = async () => {
    const payload = await exportAllTripsPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'terravista-trips-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportTripsJson = async (rawJson: string) => {
    await importTripsFromJson(rawJson);
    await hydrateTrips();
  };

  const handleCopyPlaceShareLink = () => {
    if (!selectedPlace) return;
    const url = buildPlaceShareUrl(selectedPlace);
    navigator.clipboard?.writeText(url).catch(() => {});
  };

  const handleCopyTripShareLink = () => {
    if (!activeTrip || activeTripStops.length === 0) return;
    const url = buildTripShareUrl(activeTrip.name, activeTripStops);
    navigator.clipboard?.writeText(url).catch(() => {});
  };

  const activeTrip = trips.find((t) => t.id === activeTripId) ?? trips[0];
  const isCurrentSaved = Boolean(
    selectedPlace &&
      activeTripStops.some((s) => s.placeId === selectedPlace.id)
  );
  const isCurrentVisited = Boolean(
    selectedPlace &&
      visitedPlaces.some((v) => v.placeId === selectedPlace.id)
  );
  const visitedCountriesCount = useMemo(() => {
    const countries = new Set(
      visitedPlaces.map((v) => v.country).filter((c): c is string => Boolean(c))
    );
    return countries.size;
  }, [visitedPlaces]);

  const tourFocusStop =
    isTourPlaying && activeTripStops[tourStopIndex]
      ? activeTripStops[tourStopIndex]
      : null;

  if (viewMode === 'landing') {
    return (
      <LandingPage
        onLaunchGlobe={() => setViewMode('explorer')}
        onExplorePlace={(place) => {
          setViewMode('explorer');
          handleSelectPlace(place);
        }}
      />
    );
  }

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-slate-950 select-none">
      {/* Full-Bleed Interactive 3D World Globe & Terrain Map */}
      <WorldMap3D
        mapStyle={mapStyle}
        onChangeMapStyle={handleChangeMapStyle}
        selectedPlace={selectedPlace}
        topSpots={intel?.topSpots ?? []}
        activeSpotId={activeSpotId}
        journey={journey}
        tripRoute={activeTripRoute}
        tourFocusStop={tourFocusStop}
        visitedPins={visitedPlaces}
        onSelectTopSpot={handleSelectTopSpot}
        onSelectTripStop={(stop) =>
          handleSelectPlace({
            id: stop.placeId,
            name: stop.name,
            displayName: stop.region || stop.name,
            lat: stop.lat,
            lng: stop.lng,
            placeKind: 'city',
          })
        }
        onSelectVisitedPin={(pin) =>
          handleSelectPlace({
            id: pin.placeId,
            name: pin.name,
            displayName: pin.country
              ? `${pin.name}, ${pin.country}`
              : pin.name,
            country: pin.country,
            lat: pin.lat,
            lng: pin.lng,
            placeKind: 'city',
          })
        }
        onResetGlobe={() => {
          setSelectedPlace(null);
          setIntel(null);
          setJourney(null);
          setActiveSpotId(null);
          setActiveTripRoute(null);
          setIsTourPlaying(false);
        }}
      />

      {/* Top Floating Glassmorphic Search & Controls */}
      <SearchBar
        origin={origin}
        recentSearches={recentSearches}
        savedCount={activeTripStops.length}
        visitedCount={visitedPlaces.length}
        visitedCountriesCount={visitedCountriesCount}
        selectedPlace={selectedPlace}
        onSelectPlace={handleSelectPlace}
        onDetectOrigin={handleDetectOrigin}
        onSetCustomOrigin={handleSetCustomOrigin}
        onOpenWishlist={() => setPlannerOpen(true)}
        onGoHome={() => {
          setIsTourPlaying(false);
          setViewMode('landing');
        }}
      />

      {/* Photo-Backed Landing Showcase when browsing the full 3D Globe */}
      {!selectedPlace && !activeTripRoute && !isTourPlaying && (
        <LandingShowcase onSelectPlace={handleSelectPlace} />
      )}

      {/* Floating Virtual Tour Live Banner */}
      {isTourPlaying && tourFocusStop && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2.5 rounded-full bg-slate-950/90 border border-amber-400/50 backdrop-blur-xl shadow-2xl animate-fade-in">
          <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center justify-center">
            {tourStopIndex + 1}
          </span>
          <div className="text-xs">
            <span className="text-amber-300 font-semibold">Virtual Tour:</span>{' '}
            <span className="text-white font-bold">{tourFocusStop.name}</span>
          </div>
          <button
            type="button"
            onClick={() => setIsTourPlaying(false)}
            className="px-2.5 py-1 rounded-full bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 text-[11px] font-semibold transition"
          >
            Stop
          </button>
        </div>
      )}

      {/* Left Floating Destination Visual Showcase Panel */}
      {selectedPlace && (
        <DestinationPanel
          place={selectedPlace}
          intel={intel}
          loading={loadingIntel}
          journey={journey}
          activeTripName={activeTrip?.name || 'My Dream Trip'}
          isSaved={isCurrentSaved}
          isVisited={isCurrentVisited}
          onToggleSave={handleToggleSave}
          onToggleVisited={handleToggleVisited}
          onCopyShareLink={handleCopyPlaceShareLink}
          onToggleJourneyMode={(mode) =>
            setJourney((prev) => (prev ? { ...prev, activeMode: mode } : null))
          }
          onSelectTopSpot={handleSelectTopSpot}
          onClose={() => {
            setSelectedPlace(null);
            setIntel(null);
            setJourney(null);
            setActiveSpotId(null);
          }}
        />
      )}

      {/* Bottom Floating Nearby Top Spots Hopper */}
      {selectedPlace && intel && (
        <NearbyStrip
          spots={intel.topSpots}
          onSelectSpot={handleSelectTopSpot}
        />
      )}

      {/* Local IndexedDB Multi-Trip Planner Drawer */}
      <TripPlannerDrawer
        open={plannerOpen}
        trips={trips}
        activeTripId={activeTripId}
        stops={activeTripStops}
        expenses={activeTripExpenses}
        activeTripRoute={activeTripRoute}
        loadingTripRoute={loadingTripRoute}
        isTourPlaying={isTourPlaying}
        tourStopIndex={tourStopIndex}
        onClose={() => setPlannerOpen(false)}
        onSelectTrip={handleSelectTrip}
        onCreateTrip={handleCreateTrip}
        onDeleteTrip={handleDeleteTrip}
        onReorderStops={handleReorderStops}
        onUpdateNotes={handleUpdateNotes}
        onUpdateStopSchedule={handleUpdateStopSchedule}
        onUpdateTripBudget={handleUpdateTripBudget}
        onAddExpense={handleAddExpense}
        onDeleteExpense={handleDeleteExpense}
        onFlyToStop={(stop) =>
          handleSelectPlace({
            id: stop.placeId,
            name: stop.name,
            displayName: stop.region || stop.name,
            lat: stop.lat,
            lng: stop.lng,
            placeKind: 'city',
          })
        }
        onFlyToHub={handleFlyToHub}
        onRemoveStop={handleRemoveStop}
        onVisualizeTripRoute={handleVisualizeTripRoute}
        onClearTripRoute={() => {
          setActiveTripRoute(null);
          setIsTourPlaying(false);
        }}
        onToggleVirtualTour={handleToggleVirtualTour}
        onShareTripLink={handleCopyTripShareLink}
        onExportAllTrips={handleExportAllTrips}
        onImportTripsJson={handleImportTripsJson}
      />
    </main>
  );
}

export default App;
