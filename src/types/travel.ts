export interface GeoPoint {
  lat: number;
  lng: number;
}

export type PlaceKind = 'region' | 'city' | 'landmark';

export interface PlaceSearchResult {
  id: string;
  name: string;
  displayName: string;
  country?: string;
  state?: string;
  lat: number;
  lng: number;
  /** [minLng, minLat, maxLng, maxLat] */
  bbox?: [number, number, number, number];
  placeKind: PlaceKind;
}

export interface PhotoItem {
  id: string;
  url: string;
  thumbUrl: string;
  title: string;
  author?: string;
  license?: string;
  sourceUrl?: string;
}

export interface StreetPhotoItem {
  id: string;
  thumbUrl: string;
  fullUrl: string;
  lat: number;
  lng: number;
  heading?: number;
  capturedAt?: string;
  source: 'kartaview';
}

export type ActivityCategory =
  | 'adventure'
  | 'nature'
  | 'culture'
  | 'food'
  | 'scenic';

export interface ActivityItem {
  id: string;
  title: string;
  category: ActivityCategory;
  description: string;
  source: 'wikivoyage' | 'osm' | 'curated';
  lat?: number;
  lng?: number;
}

export interface TopSpot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  summary: string;
  thumbnailUrl?: string;
  badge: string;
  prominenceScore: number;
  distanceKm?: number;
  wikiTitle?: string;
}

export interface DailyForecast {
  date: string;
  minC: number;
  maxC: number;
  weatherCode: number;
}

export interface MonthlyClimatePoint {
  month: string; // 'Jan'..'Dec'
  avgTempC: number;
  precipMm: number;
  tag: 'best' | 'snow' | 'rainy' | 'mild';
}

export interface WeatherSnapshot {
  temperatureC: number;
  feelsLikeC: number;
  weatherCode: number;
  weatherLabel: string;
  windKmh: number;
  elevationM?: number;
  timezone?: string;
  sunrise?: string;
  sunset?: string;
  dailyForecast: DailyForecast[];
  monthlyClimate?: MonthlyClimatePoint[];
}

export interface DestinationIntel {
  place: PlaceSearchResult;
  summary: string;
  famousFor: string[];
  heroImage?: string;
  photos: PhotoItem[];
  streetPhotos: StreetPhotoItem[];
  topSpots: TopSpot[];
  activities: ActivityItem[];
  weather?: WeatherSnapshot;
  wikiUrl?: string;
  wikivoyageUrl?: string;
  fetchedAt: number;
}

export interface OriginLocation {
  name: string;
  lat: number;
  lng: number;
  isAutoDetected: boolean;
}

export interface JourneyInfo {
  origin: OriginLocation;
  destination: PlaceSearchResult;
  distanceKm: number;
  estFlightHours: number;
  estDriveHours?: number;
  estWalkHours?: number;
  arcCoords: [number, number][];
  roadCoords?: [number, number][];
  walkCoords?: [number, number][];
  activeMode: 'arc' | 'road' | 'walk';
}

export interface TripCollection {
  id: string;
  name: string;
  coverImageUrl?: string;
  budgetLimit?: number;
  currency?: string;
  createdAt: number;
  updatedAt: number;
}

export type StopTimeSlot = 'morning' | 'afternoon' | 'evening' | 'anytime';

export interface TripStop {
  id: string;
  tripId: string;
  placeId: string;
  name: string;
  region?: string;
  lat: number;
  lng: number;
  thumbnailUrl?: string;
  summary?: string;
  notes?: string;
  dayNumber?: number;
  timeSlot?: StopTimeSlot;
  orderIndex: number;
  addedAt: number;
}

export type ExpenseCategory =
  | 'transport'
  | 'stay'
  | 'food'
  | 'activity'
  | 'other';

export interface TripExpense {
  id: string;
  tripId: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  createdAt: number;
}

export interface TransportHub {
  id: string;
  name: string;
  kind: 'airport' | 'train';
  code?: string;
  lat: number;
  lng: number;
  distanceKm: number;
  estDriveHours: number;
}

export interface MultiStopRouteOverlay {
  tripId: string;
  tripName: string;
  stops: TripStop[];
  coords: [number, number][];
  totalDistanceKm: number;
  totalDurationHours: number;
  isRoadRoute: boolean;
  legs: Array<{ distanceKm: number; durationHours: number }>;
  elevationsM?: Array<{ label: string; elevationM: number }>;
}

export interface VisitedPlaceRecord {
  id: string;
  placeId: string;
  name: string;
  country?: string;
  lat: number;
  lng: number;
  visitedAt: number;
}

export interface TripExportPayload {
  version: 2;
  exportedAt: string;
  trips: Array<{
    trip: TripCollection;
    stops: TripStop[];
    expenses?: TripExpense[];
  }>;
}

export type MapStyleMode = 'explorer' | 'satellite3d';
