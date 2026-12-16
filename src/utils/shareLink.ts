import type { PlaceSearchResult, TripStop } from '../types/travel';

interface SharedPlacePayload {
  n: string;
  d: string;
  lat: number;
  lng: number;
  k: PlaceSearchResult['placeKind'];
  c?: string;
}

interface SharedTripPayload {
  name: string;
  stops: Array<{
    n: string;
    r?: string;
    lat: number;
    lng: number;
  }>;
}

function encodeBase64Utf8(obj: unknown): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Utf8<T>(str: string): T | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

export function buildPlaceShareUrl(place: PlaceSearchResult): string {
  const payload: SharedPlacePayload = {
    n: place.name,
    d: place.displayName,
    lat: Number(place.lat.toFixed(4)),
    lng: Number(place.lng.toFixed(4)),
    k: place.placeKind,
    c: place.country,
  };
  const encoded = encodeBase64Utf8(payload);
  return `${window.location.origin}${window.location.pathname}#place=${encoded}`;
}

export function buildTripShareUrl(
  tripName: string,
  stops: TripStop[]
): string {
  const payload: SharedTripPayload = {
    name: tripName,
    stops: stops.slice(0, 12).map((s) => ({
      n: s.name,
      r: s.region,
      lat: Number(s.lat.toFixed(4)),
      lng: Number(s.lng.toFixed(4)),
    })),
  };
  const encoded = encodeBase64Utf8(payload);
  return `${window.location.origin}${window.location.pathname}#trip=${encoded}`;
}

export function parseInitialShareHash():
  | { kind: 'place'; place: PlaceSearchResult }
  | { kind: 'trip'; tripName: string; stops: SharedTripPayload['stops'] }
  | null {
  const hash = window.location.hash;
  if (!hash) return null;

  if (hash.startsWith('#place=')) {
    const data = decodeBase64Utf8<SharedPlacePayload>(hash.slice(7));
    if (!data?.n || typeof data.lat !== 'number') return null;
    return {
      kind: 'place',
      place: {
        id: `shared_${data.n.toLowerCase().replace(/\W+/g, '_')}`,
        name: data.n,
        displayName: data.d || data.n,
        country: data.c,
        lat: data.lat,
        lng: data.lng,
        placeKind: data.k || 'city',
      },
    };
  }

  if (hash.startsWith('#trip=')) {
    const data = decodeBase64Utf8<SharedTripPayload>(hash.slice(6));
    if (!data?.name || !Array.isArray(data.stops) || data.stops.length === 0) {
      return null;
    }
    return {
      kind: 'trip',
      tripName: data.name,
      stops: data.stops,
    };
  }

  return null;
}
