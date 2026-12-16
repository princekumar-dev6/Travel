import Dexie, { type Table } from 'dexie';
import type {
  DestinationIntel,
  ExpenseCategory,
  MapStyleMode,
  OriginLocation,
  PlaceSearchResult,
  StopTimeSlot,
  TripCollection,
  TripExpense,
  TripExportPayload,
  TripStop,
  VisitedPlaceRecord,
} from '../types/travel';

export interface CacheEntry {
  cacheKey: string;
  payload: DestinationIntel;
  expiresAt: number;
}

export interface UserPreferencesRecord {
  id: string; // singleton 'default'
  originLocation?: OriginLocation;
  mapStyle: MapStyleMode;
  activeTripId?: string;
  recentSearches: PlaceSearchResult[];
}

interface LegacySavedStop {
  id: string;
  placeId: string;
  name: string;
  region?: string;
  lat: number;
  lng: number;
  thumbnailUrl?: string;
  summary?: string;
  addedAt: number;
}

const DEFAULT_TRIP_ID = 'trip_default';

class TerraVistaDB extends Dexie {
  destinationCache!: Table<CacheEntry, string>;
  savedStops!: Table<LegacySavedStop, string>;
  trips!: Table<TripCollection, string>;
  tripStops!: Table<TripStop, string>;
  tripExpenses!: Table<TripExpense, string>;
  visitedPlaces!: Table<VisitedPlaceRecord, string>;
  preferences!: Table<UserPreferencesRecord, string>;

  constructor() {
    super('terravista_db');

    this.version(1).stores({
      destinationCache: 'cacheKey, expiresAt',
      savedStops: 'id, placeId, addedAt',
      preferences: 'id',
    });

    this.version(2)
      .stores({
        destinationCache: 'cacheKey, expiresAt',
        savedStops: 'id, placeId, addedAt',
        trips: 'id, updatedAt',
        tripStops: 'id, tripId, placeId, [tripId+orderIndex]',
        preferences: 'id',
      })
      .upgrade(async (tx) => {
        const legacyStops = await tx.table<LegacySavedStop>('savedStops').toArray();
        const now = Date.now();
        await tx.table<TripCollection>('trips').put({
          id: DEFAULT_TRIP_ID,
          name: 'My Dream Trip',
          coverImageUrl: legacyStops[0]?.thumbnailUrl,
          createdAt: now,
          updatedAt: now,
        });

        for (let i = 0; i < legacyStops.length; i++) {
          const s = legacyStops[i];
          await tx.table<TripStop>('tripStops').put({
            id: s.id,
            tripId: DEFAULT_TRIP_ID,
            placeId: s.placeId,
            name: s.name,
            region: s.region,
            lat: s.lat,
            lng: s.lng,
            thumbnailUrl: s.thumbnailUrl,
            summary: s.summary,
            orderIndex: i,
            addedAt: s.addedAt,
          });
        }
      });

    this.version(3).stores({
      destinationCache: 'cacheKey, expiresAt',
      savedStops: 'id, placeId, addedAt',
      trips: 'id, updatedAt',
      tripStops: 'id, tripId, placeId, [tripId+orderIndex]',
      visitedPlaces: 'id, placeId, country, visitedAt',
      preferences: 'id',
    });

    this.version(4).stores({
      destinationCache: 'cacheKey, expiresAt',
      savedStops: 'id, placeId, addedAt',
      trips: 'id, updatedAt',
      tripStops: 'id, tripId, placeId, [tripId+orderIndex]',
      tripExpenses: 'id, tripId, category, createdAt',
      visitedPlaces: 'id, placeId, country, visitedAt',
      preferences: 'id',
    });
  }
}

export const db = new TerraVistaDB();

// ---------------------------------------------------------------------------
// CACHE HELPERS
// ---------------------------------------------------------------------------

export async function getCachedDestination(
  cacheKey: string
): Promise<DestinationIntel | null> {
  try {
    const entry = await db.destinationCache.get(cacheKey);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      await db.destinationCache.delete(cacheKey);
      return null;
    }
    return entry.payload;
  } catch {
    return null;
  }
}

export async function setCachedDestination(
  cacheKey: string,
  payload: DestinationIntel,
  ttlMs = 24 * 60 * 60 * 1000
): Promise<void> {
  try {
    await db.destinationCache.put({
      cacheKey,
      payload,
      expiresAt: Date.now() + ttlMs,
    });
  } catch {
    // Ignore quota errors gracefully
  }
}

// ---------------------------------------------------------------------------
// PREFERENCES HELPERS
// ---------------------------------------------------------------------------

export async function getUserPreferences(): Promise<UserPreferencesRecord> {
  try {
    const record = await db.preferences.get('default');
    if (record) return record;
  } catch {
    // Fallback below
  }
  return {
    id: 'default',
    mapStyle: 'satellite3d',
    activeTripId: DEFAULT_TRIP_ID,
    recentSearches: [],
  };
}

export async function saveUserPreferences(
  partial: Partial<Omit<UserPreferencesRecord, 'id'>>
): Promise<void> {
  try {
    const current = await getUserPreferences();
    await db.preferences.put({
      ...current,
      ...partial,
      id: 'default',
    });
  } catch {
    // Ignore storage errors
  }
}

export async function addRecentSearch(place: PlaceSearchResult): Promise<void> {
  const prefs = await getUserPreferences();
  const filtered = prefs.recentSearches.filter((p) => p.id !== place.id);
  const updated = [place, ...filtered].slice(0, 8);
  await saveUserPreferences({ recentSearches: updated });
}

// ---------------------------------------------------------------------------
// MULTI-TRIP & ORDERED ITINERARY HELPERS (IndexedDB)
// ---------------------------------------------------------------------------

export async function ensureDefaultTrip(): Promise<TripCollection[]> {
  const existing = await db.trips.orderBy('updatedAt').reverse().toArray();
  if (existing.length > 0) return existing;

  const now = Date.now();
  const initial: TripCollection = {
    id: DEFAULT_TRIP_ID,
    name: 'My Dream Trip',
    createdAt: now,
    updatedAt: now,
  };
  await db.trips.put(initial);
  return [initial];
}

export async function createTrip(name: string): Promise<TripCollection> {
  const trimmed = name.trim() || 'Untitled Trip';
  const now = Date.now();
  const trip: TripCollection = {
    id: `trip_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    createdAt: now,
    updatedAt: now,
  };
  await db.trips.put(trip);
  return trip;
}

export async function deleteTrip(tripId: string): Promise<TripCollection[]> {
  await db.transaction('rw', db.trips, db.tripStops, db.tripExpenses, async () => {
    await db.tripStops.where('tripId').equals(tripId).delete();
    await db.tripExpenses.where('tripId').equals(tripId).delete();
    await db.trips.delete(tripId);
  });
  return ensureDefaultTrip();
}

export async function getStopsForTrip(tripId: string): Promise<TripStop[]> {
  const stops = await db.tripStops.where('tripId').equals(tripId).toArray();
  return stops.sort((a, b) => a.orderIndex - b.orderIndex);
}

export async function getAllTripStops(): Promise<TripStop[]> {
  return db.tripStops.toArray();
}

export async function toggleStopInTrip(
  tripId: string,
  stopData: Omit<TripStop, 'id' | 'tripId' | 'orderIndex' | 'addedAt'>
): Promise<{ saved: boolean; stops: TripStop[] }> {
  const current = await getStopsForTrip(tripId);
  const existing = current.find((s) => s.placeId === stopData.placeId);

  if (existing) {
    await db.tripStops.delete(existing.id);
    const remaining = await getStopsForTrip(tripId);
    await reorderTripStops(
      tripId,
      remaining.map((s) => s.id)
    );
    return { saved: false, stops: await getStopsForTrip(tripId) };
  }

  const now = Date.now();
  await db.tripStops.put({
    ...stopData,
    id: `stop_${now}_${Math.random().toString(36).slice(2, 6)}`,
    tripId,
    orderIndex: current.length,
    addedAt: now,
  });

  await db.trips.update(tripId, {
    updatedAt: now,
    ...(current.length === 0 && stopData.thumbnailUrl
      ? { coverImageUrl: stopData.thumbnailUrl }
      : {}),
  });

  return { saved: true, stops: await getStopsForTrip(tripId) };
}

export async function reorderTripStops(
  tripId: string,
  orderedStopIds: string[]
): Promise<TripStop[]> {
  const now = Date.now();
  await db.transaction('rw', db.tripStops, db.trips, async () => {
    for (let idx = 0; idx < orderedStopIds.length; idx++) {
      await db.tripStops.update(orderedStopIds[idx], { orderIndex: idx });
    }
    await db.trips.update(tripId, { updatedAt: now });
  });
  return getStopsForTrip(tripId);
}

export async function updateStopNotes(
  stopId: string,
  notes: string
): Promise<void> {
  await db.tripStops.update(stopId, { notes });
}

export async function updateStopSchedule(
  stopId: string,
  patch: { dayNumber?: number; timeSlot?: StopTimeSlot }
): Promise<void> {
  await db.tripStops.update(stopId, patch);
}

export async function updateTripBudget(
  tripId: string,
  patch: { budgetLimit?: number; currency?: string }
): Promise<void> {
  await db.trips.update(tripId, { ...patch, updatedAt: Date.now() });
}

export async function getExpensesForTrip(tripId: string): Promise<TripExpense[]> {
  const list = await db.tripExpenses.where('tripId').equals(tripId).toArray();
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addTripExpense(
  tripId: string,
  data: { title: string; amount: number; category: ExpenseCategory }
): Promise<TripExpense[]> {
  await db.tripExpenses.put({
    id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tripId,
    title: data.title.trim(),
    amount: Math.max(0, data.amount),
    category: data.category,
    createdAt: Date.now(),
  });
  return getExpensesForTrip(tripId);
}

export async function deleteTripExpense(
  tripId: string,
  expenseId: string
): Promise<TripExpense[]> {
  await db.tripExpenses.delete(expenseId);
  return getExpensesForTrip(tripId);
}

export async function exportAllTripsPayload(): Promise<TripExportPayload> {
  const trips = await ensureDefaultTrip();
  const bundled = await Promise.all(
    trips.map(async (trip) => ({
      trip,
      stops: await getStopsForTrip(trip.id),
      expenses: await getExpensesForTrip(trip.id),
    }))
  );
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    trips: bundled,
  };
}

export async function importTripsFromJson(
  rawJson: string
): Promise<{ importedTrips: number; importedStops: number }> {
  const parsed = JSON.parse(rawJson) as
    | TripExportPayload
    | Array<{
        placeId?: string;
        name: string;
        region?: string;
        lat: number;
        lng: number;
        thumbnailUrl?: string;
        summary?: string;
      }>;

  let importedTrips = 0;
  let importedStops = 0;

  // Support v2 TripExportPayload
  if (!Array.isArray(parsed) && parsed && Array.isArray(parsed.trips)) {
    for (const entry of parsed.trips) {
      if (!entry.trip?.name || !Array.isArray(entry.stops)) continue;
      const newTrip = await createTrip(entry.trip.name);
      if (entry.trip.budgetLimit || entry.trip.currency) {
        await updateTripBudget(newTrip.id, {
          budgetLimit: entry.trip.budgetLimit,
          currency: entry.trip.currency,
        });
      }
      importedTrips++;
      for (let i = 0; i < entry.stops.length; i++) {
        const s = entry.stops[i];
        if (typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
        await db.tripStops.put({
          id: `imp_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          tripId: newTrip.id,
          placeId: s.placeId || `imp_place_${s.name}_${i}`,
          name: s.name,
          region: s.region,
          lat: s.lat,
          lng: s.lng,
          thumbnailUrl: s.thumbnailUrl,
          summary: s.summary,
          notes: s.notes,
          dayNumber: s.dayNumber ?? 1,
          timeSlot: s.timeSlot ?? 'anytime',
          orderIndex: i,
          addedAt: Date.now(),
        });
        importedStops++;
      }
      if (Array.isArray(entry.expenses)) {
        for (const exp of entry.expenses) {
          if (!exp.title || typeof exp.amount !== 'number') continue;
          await addTripExpense(newTrip.id, {
            title: exp.title,
            amount: exp.amount,
            category: exp.category || 'other',
          });
        }
      }
    }
    return { importedTrips, importedStops };
  }

  // Backward-compatible support for v1 flat array export
  if (Array.isArray(parsed) && parsed.length > 0) {
    const newTrip = await createTrip('Imported Trip');
    importedTrips = 1;
    for (let i = 0; i < parsed.length; i++) {
      const s = parsed[i];
      if (typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
      await db.tripStops.put({
        id: `imp_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        tripId: newTrip.id,
        placeId: s.placeId || `imp_place_${s.name}_${i}`,
        name: s.name,
        region: s.region,
        lat: s.lat,
        lng: s.lng,
        thumbnailUrl: s.thumbnailUrl,
        summary: s.summary,
        orderIndex: i,
        addedAt: Date.now(),
      });
      importedStops++;
    }
  }

  return { importedTrips, importedStops };
}

// ---------------------------------------------------------------------------
// VISITED PLACES (3D Scratch Globe, IndexedDB v3)
// ---------------------------------------------------------------------------

export async function getVisitedPlaces(): Promise<VisitedPlaceRecord[]> {
  try {
    return await db.visitedPlaces.orderBy('visitedAt').reverse().toArray();
  } catch {
    return [];
  }
}

export async function toggleVisitedPlace(
  place: Omit<VisitedPlaceRecord, 'id' | 'visitedAt'>
): Promise<{ visited: boolean; all: VisitedPlaceRecord[] }> {
  const existing = await db.visitedPlaces
    .where('placeId')
    .equals(place.placeId)
    .first();

  if (existing) {
    await db.visitedPlaces.delete(existing.id);
    return { visited: false, all: await getVisitedPlaces() };
  }

  await db.visitedPlaces.put({
    ...place,
    id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    visitedAt: Date.now(),
  });
  return { visited: true, all: await getVisitedPlaces() };
}
