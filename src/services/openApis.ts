import {
  getCachedDestination,
  setCachedDestination,
} from '../db/terravistaDb';
import type {
  ActivityCategory,
  ActivityItem,
  DestinationIntel,
  GeoPoint,
  MonthlyClimatePoint,
  MultiStopRouteOverlay,
  PhotoItem,
  PlaceKind,
  PlaceSearchResult,
  StreetPhotoItem,
  TopSpot,
  TransportHub,
  TripStop,
  WeatherSnapshot,
} from '../types/travel';
import {
  buildGreatCircleArc,
  estimateFlightHours,
  getWeatherLabel,
  haversineKm,
} from '../utils/geo';

// ---------------------------------------------------------------------------
// 1. GLOBAL SEARCH (Photon + Nominatim fallback, zero API keys)
// ---------------------------------------------------------------------------

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_id?: number;
    osm_type?: string;
    osm_value?: string;
    type?: string;
    name?: string;
    country?: string;
    state?: string;
    city?: string;
    extent?: [number, number, number, number];
  };
}

function inferPlaceKind(type?: string, osmValue?: string): PlaceKind {
  const t = (type || osmValue || '').toLowerCase();
  if (
    t === 'state' ||
    t === 'country' ||
    t === 'region' ||
    t === 'county' ||
    t === 'province' ||
    t === 'administrative'
  ) {
    return 'region';
  }
  if (
    t === 'city' ||
    t === 'town' ||
    t === 'village' ||
    t === 'municipality' ||
    t === 'locality' ||
    t === 'district'
  ) {
    return 'city';
  }
  return 'landmark';
}

export async function searchPlaces(query: string): Promise<PlaceSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  try {
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=7&lang=en`
    );
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const results: PlaceSearchResult[] = [];
      const seen = new Set<string>();

      for (const f of data.features ?? []) {
        const p = f.properties;
        const name = p.name || p.city || p.state || p.country;
        if (!name) continue;
        const [lng, lat] = f.geometry.coordinates;
        const parts = [name];
        if (p.state && p.state !== name) parts.push(p.state);
        if (p.country && p.country !== name) parts.push(p.country);
        const displayName = parts.join(', ');

        const dedupeKey = `${name.toLowerCase()}|${(p.country || '').toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        // Photon extent is [minLon, maxLat, maxLon, minLat]
        let bbox: [number, number, number, number] | undefined;
        if (p.extent && p.extent.length === 4) {
          const [minLon, maxLat, maxLon, minLat] = p.extent;
          bbox = [
            Math.min(minLon, maxLon),
            Math.min(minLat, maxLat),
            Math.max(minLon, maxLon),
            Math.max(minLat, maxLat),
          ];
        }

        results.push({
          id: `${p.osm_type || 'p'}_${p.osm_id || `${lat.toFixed(3)}_${lng.toFixed(3)}`}`,
          name,
          displayName,
          country: p.country,
          state: p.state,
          lat,
          lng,
          bbox,
          placeKind: inferPlaceKind(p.type, p.osm_value),
        });
      }
      if (results.length > 0) return results;
    }
  } catch {
    // Fallback to Nominatim
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=6&addressdetails=1&q=${encodeURIComponent(trimmed)}`
    );
    if (!res.ok) return [];
    const items = (await res.json()) as Array<{
      place_id: number;
      display_name: string;
      name?: string;
      lat: string;
      lon: string;
      type?: string;
      boundingbox?: [string, string, string, string];
      address?: { country?: string; state?: string };
    }>;

    return items.map((item) => {
      const name = item.name || item.display_name.split(',')[0].trim();
      let bbox: [number, number, number, number] | undefined;
      if (item.boundingbox && item.boundingbox.length === 4) {
        const [south, north, west, east] = item.boundingbox.map(Number);
        bbox = [west, south, east, north];
      }
      return {
        id: `nom_${item.place_id}`,
        name,
        displayName: item.display_name.split(',').slice(0, 3).join(','),
        country: item.address?.country,
        state: item.address?.state,
        lat: Number(item.lat),
        lng: Number(item.lon),
        bbox,
        placeKind: inferPlaceKind(item.type),
      };
    });
  } catch {
    return [];
  }
}

export async function reverseGeocodeCity(
  lat: number,
  lng: number
): Promise<string> {
  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}&lang=en`
    );
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const p = data.features?.[0]?.properties;
      if (p) {
        const city = p.city || p.name || p.state;
        if (city && p.country) return `${city}, ${p.country}`;
        if (city) return city;
      }
    }
  } catch {
    // Ignore
  }
  return 'Your Location';
}

// ---------------------------------------------------------------------------
// 2. LIVE WEATHER & ELEVATION (Open-Meteo, zero API key)
// ---------------------------------------------------------------------------

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function classifyMonthTag(
  avgTempC: number,
  precipMm: number
): MonthlyClimatePoint['tag'] {
  if (avgTempC <= 3) return 'snow';
  if (precipMm >= 160) return 'rainy';
  if (avgTempC >= 12 && avgTempC <= 26 && precipMm < 120) return 'best';
  return 'mild';
}

function estimateFallbackMonthlyClimate(
  lat: number,
  elevationM = 200
): MonthlyClimatePoint[] {
  const absLat = Math.abs(lat);
  const isNorth = lat >= 0;
  const elevDrop = (elevationM / 1000) * 6.2;
  const meanAnnual = Math.max(-4, 28 - absLat * 0.48 - elevDrop);
  const amp = Math.min(14, Math.max(2.5, absLat * 0.25));

  return MONTH_NAMES.map((month, idx) => {
    const phase = isNorth ? ((idx - 6) / 12) * Math.PI * 2 : (idx / 12) * Math.PI * 2;
    const avgTempC = Math.round(meanAnnual + Math.cos(phase) * amp);
    // Rough seasonal rainfall curve (monsoon bump in S. Asia Jun-Aug)
    const isSouthAsiaMonsoon =
      lat > 8 && lat < 35 && idx >= 5 && idx <= 8 ? 190 : 55;
    const precipMm = Math.round(isSouthAsiaMonsoon);
    return {
      month,
      avgTempC,
      precipMm,
      tag: classifyMonthTag(avgTempC, precipMm),
    };
  });
}

async function fetchMonthlyClimate(
  lat: number,
  lng: number,
  elevationM?: number
): Promise<MonthlyClimatePoint[]> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    // Use last full calendar year from Open-Meteo free historical archive
    const year = new Date().getFullYear() - 1;
    const url =
      `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}` +
      `&start_date=${year}-01-01&end_date=${year}-12-31&daily=temperature_2m_mean,precipitation_sum&timezone=auto`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return estimateFallbackMonthlyClimate(lat, elevationM);

    const data = (await res.json()) as {
      daily?: {
        time: string[];
        temperature_2m_mean: Array<number | null>;
        precipitation_sum: Array<number | null>;
      };
    };
    const times = data.daily?.time ?? [];
    if (times.length < 300) return estimateFallbackMonthlyClimate(lat, elevationM);

    const buckets = Array.from({ length: 12 }, () => ({
      tempSum: 0,
      tempCount: 0,
      precipSum: 0,
    }));

    for (let i = 0; i < times.length; i++) {
      const m = Number(times[i].slice(5, 7)) - 1;
      if (m < 0 || m > 11) continue;
      const t = data.daily?.temperature_2m_mean[i];
      const p = data.daily?.precipitation_sum[i];
      if (typeof t === 'number') {
        buckets[m].tempSum += t;
        buckets[m].tempCount += 1;
      }
      if (typeof p === 'number') {
        buckets[m].precipSum += p;
      }
    }

    return buckets.map((b, idx) => {
      const avgTempC =
        b.tempCount > 0 ? Math.round(b.tempSum / b.tempCount) : 15;
      const precipMm = Math.round(b.precipSum);
      return {
        month: MONTH_NAMES[idx],
        avgTempC,
        precipMm,
        tag: classifyMonthTag(avgTempC, precipMm),
      };
    });
  } catch {
    return estimateFallbackMonthlyClimate(lat, elevationM);
  }
}

export async function fetchWeather(
  lat: number,
  lng: number
): Promise<WeatherSnapshot | undefined> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
      `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&forecast_days=4&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      elevation?: number;
      timezone?: string;
      current?: {
        temperature_2m: number;
        apparent_temperature: number;
        weather_code: number;
        wind_speed_10m: number;
      };
      daily?: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        sunrise?: string[];
        sunset?: string[];
      };
    };
    if (!data.current) return undefined;

    const elevationM =
      typeof data.elevation === 'number' ? Math.round(data.elevation) : undefined;
    const monthlyClimate = await fetchMonthlyClimate(lat, lng, elevationM);

    const dailyForecast = (data.daily?.time ?? []).slice(0, 3).map((date, idx) => ({
      date,
      minC: Math.round(data.daily?.temperature_2m_min[idx] ?? 0),
      maxC: Math.round(data.daily?.temperature_2m_max[idx] ?? 0),
      weatherCode: data.daily?.weather_code[idx] ?? 0,
    }));

    return {
      temperatureC: Math.round(data.current.temperature_2m),
      feelsLikeC: Math.round(data.current.apparent_temperature),
      weatherCode: data.current.weather_code,
      weatherLabel: getWeatherLabel(data.current.weather_code),
      windKmh: Math.round(data.current.wind_speed_10m),
      elevationM,
      timezone: data.timezone,
      sunrise: data.daily?.sunrise?.[0],
      sunset: data.daily?.sunset?.[0],
      dailyForecast,
      monthlyClimate,
    };
  } catch {
    return undefined;
  }
}

export async function fetchStopElevations(
  stops: TripStop[]
): Promise<Array<{ label: string; elevationM: number }>> {
  if (stops.length === 0) return [];
  try {
    const lats = stops.map((s) => s.lat.toFixed(4)).join(',');
    const lngs = stops.map((s) => s.lng.toFixed(4)).join(',');
    const res = await fetch(
      `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { elevation?: number[] };
    const elevs = data.elevation ?? [];
    return stops.map((s, idx) => ({
      label: s.name.split(',')[0],
      elevationM: Math.round(elevs[idx] ?? 0),
    }));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// 3. WIKIPEDIA SUMMARY & FAMOUS-FOR EXTRACTION
// ---------------------------------------------------------------------------

interface WikiSummaryResult {
  title: string;
  extract: string;
  heroImage?: string;
  heroThumb?: string;
  pageUrl?: string;
}

async function fetchWikipediaSummary(
  place: PlaceSearchResult
): Promise<WikiSummaryResult | null> {
  const candidates = [
    place.name,
    place.state && place.state !== place.name
      ? `${place.name}, ${place.state}`
      : null,
    place.country && place.country !== place.name
      ? `${place.name}, ${place.country}`
      : null,
  ].filter((x): x is string => Boolean(x));

  for (const candidate of candidates) {
    try {
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
          candidate.replace(/ /g, '_')
        )}`
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        type?: string;
        title?: string;
        extract?: string;
        originalimage?: { source: string };
        thumbnail?: { source: string };
        content_urls?: { desktop?: { page?: string } };
      };
      if (data.type === 'disambiguation' || !data.extract) continue;
      return {
        title: data.title || place.name,
        extract: cleanProse(data.extract),
        heroImage: data.originalimage?.source || data.thumbnail?.source,
        heroThumb: data.thumbnail?.source || data.originalimage?.source,
        pageUrl: data.content_urls?.desktop?.page,
      };
    } catch {
      // Try next
    }
  }

  // Fallback: Wikipedia OpenSearch
  try {
    const q = place.country ? `${place.name} ${place.country}` : place.name;
    const searchRes = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        q
      )}&srlimit=1&format=json&origin=*`
    );
    if (!searchRes.ok) return null;
    const searchData = (await searchRes.json()) as {
      query?: { search?: Array<{ title: string }> };
    };
    const bestTitle = searchData.query?.search?.[0]?.title;
    if (!bestTitle) return null;

    const sumRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        bestTitle.replace(/ /g, '_')
      )}`
    );
    if (!sumRes.ok) return null;
    const data = (await sumRes.json()) as {
      title?: string;
      extract?: string;
      originalimage?: { source: string };
      thumbnail?: { source: string };
      content_urls?: { desktop?: { page?: string } };
    };
    if (!data.extract) return null;
    return {
      title: data.title || place.name,
      extract: cleanProse(data.extract),
      heroImage: data.originalimage?.source || data.thumbnail?.source,
      heroThumb: data.thumbnail?.source || data.originalimage?.source,
      pageUrl: data.content_urls?.desktop?.page,
    };
  } catch {
    return null;
  }
}

const FAMOUS_KEYWORDS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /himalaya|alpine|snow[- ]?capped|mountain|peak|hill station/i, label: 'Mountain Landscapes' },
  { pattern: /paragliding|trekking|skiing|rafting|mountaineering|adventure/i, label: 'Adventure Sports' },
  { pattern: /monaster|tibetan|buddhist|temple|shrine|pilgrimage|spiritual/i, label: 'Temples & Monasteries' },
  { pattern: /valley|glacier|meadow|forest|national park|wildlife/i, label: 'Valleys & Nature' },
  { pattern: /beach|coast|island|lagoon|coral|surf/i, label: 'Coastal Beauty' },
  { pattern: /heritage|unesco|colonial|palace|fort|historic|ancient|architecture/i, label: 'Historic Heritage' },
  { pattern: /cuisine|food|culinary|cafe|coffee|wine|tea|apple|orchard/i, label: 'Local Flavors & Cafés' },
  { pattern: /lake|river|waterfall|hot spring|fjord/i, label: 'Lakes & Rivers' },
  { pattern: /art|museum|music|festival|culture|nightlife/i, label: 'Culture & Festivals' },
  { pattern: /desert|dune|oasis|canyon/i, label: 'Dramatic Terrain' },
  { pattern: /scenic|railway|toy train|pass|road trip/i, label: 'Scenic Routes' },
];

function extractFamousTags(text: string, placeKind: PlaceKind): string[] {
  const tags: string[] = [];
  for (const item of FAMOUS_KEYWORDS) {
    if (item.pattern.test(text)) {
      tags.push(item.label);
    }
    if (tags.length >= 5) break;
  }
  if (tags.length < 3) {
    const defaults =
      placeKind === 'region'
        ? ['Scenic Exploration', 'Local Culture', 'Road Trip Ready']
        : ['Local Heritage', 'Photography Spots', 'Guided Discovery'];
    for (const d of defaults) {
      if (!tags.includes(d)) tags.push(d);
      if (tags.length >= 4) break;
    }
  }
  return tags;
}

// ---------------------------------------------------------------------------
// 4. WIKIVOYAGE GUIDE PARSER (Curated Cities, Top Spots & Activities)
// ---------------------------------------------------------------------------

interface WikivoyageData {
  url?: string;
  curatedPlaceNames: string[];
  activities: ActivityItem[];
  understandSnippet?: string;
}

function classifyActivity(text: string): ActivityCategory {
  if (/trek|hike|paraglid|ski|raft|climb|bike|camp|kayak|dive|surf|zipline|adventure|trail/i.test(text)) {
    return 'adventure';
  }
  if (/temple|monaster|museum|fort|palace|church|heritage|history|art|festival|market|old town/i.test(text)) {
    return 'culture';
  }
  if (/food|eat|cafe|coffee|tea|wine|cuisine|restaurant|dish|street food|apple|local/i.test(text)) {
    return 'food';
  }
  if (/drive|pass|train|railway|viewpoint|sunset|panoram|bridge|cable car|gondola|boat/i.test(text)) {
    return 'scenic';
  }
  return 'nature';
}

function cleanProse(text: string): string {
  return text
    .replace(/\(\s*[,;:]\s*/g, '(')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtml(html: string): string {
  return cleanProse(
    html
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\[\d+\]/g, '')
  );
}

async function fetchWikivoyageGuide(placeName: string): Promise<WikivoyageData> {
  const empty: WikivoyageData = { curatedPlaceNames: [], activities: [] };
  try {
    // 1. Find exact Wikivoyage page title
    const searchRes = await fetch(
      `https://en.wikivoyage.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        placeName
      )}&srlimit=1&format=json&origin=*`
    );
    if (!searchRes.ok) return empty;
    const searchJson = (await searchRes.json()) as {
      query?: { search?: Array<{ title: string }> };
    };
    const title = searchJson.query?.search?.[0]?.title;
    if (!title) return empty;

    // Only accept if title is reasonably related
    const normTitle = title.toLowerCase();
    const normPlace = placeName.toLowerCase();
    if (
      !normTitle.includes(normPlace.split(' ')[0]) &&
      !normPlace.includes(normTitle.split(' ')[0])
    ) {
      return empty;
    }

    const pageUrl = `https://en.wikivoyage.org/wiki/${encodeURIComponent(
      title.replace(/ /g, '_')
    )}`;

    // 2. Fetch sections list
    const secRes = await fetch(
      `https://en.wikivoyage.org/w/api.php?action=parse&page=${encodeURIComponent(
        title
      )}&prop=sections&format=json&origin=*`
    );
    if (!secRes.ok) return { ...empty, url: pageUrl };
    const secJson = (await secRes.json()) as {
      parse?: { sections?: Array<{ index: string; line: string }> };
    };
    const sections = secJson.parse?.sections ?? [];

    const findSec = (names: string[]) =>
      sections.find((s) =>
        names.some((n) => s.line.toLowerCase().trim() === n)
      );

    const citiesSec = findSec(['cities', 'towns', 'cities and towns']);
    const otherDestSec = findSec(['other destinations', 'regions']);
    const doSec = findSec(['do', 'activities']);
    const seeSec = findSec(['see']);

    const curatedPlaceNames: string[] = [];
    const activities: ActivityItem[] = [];

    const fetchSectionHtml = async (index?: string) => {
      if (!index) return '';
      const r = await fetch(
        `https://en.wikivoyage.org/w/api.php?action=parse&page=${encodeURIComponent(
          title
        )}&section=${index}&prop=text&format=json&origin=*`
      );
      if (!r.ok) return '';
      const j = (await r.json()) as { parse?: { text?: { '*': string } } };
      return j.parse?.text?.['*'] || '';
    };

    const [citiesHtml, otherHtml, doHtml, seeHtml] = await Promise.all([
      fetchSectionHtml(citiesSec?.index),
      fetchSectionHtml(otherDestSec?.index),
      fetchSectionHtml(doSec?.index),
      fetchSectionHtml(seeSec?.index),
    ]);

    // Parse linked destination names from Cities & Other destinations
    const extractLinkedItems = (html: string) => {
      const liMatches = html.match(/<li[\s\S]*?<\/li>/gi) ?? [];
      for (const li of liMatches) {
        const aMatch = li.match(/<a[^>]+title="([^"]+)"[^>]*>([^<]+)<\/a>/i);
        if (aMatch) {
          const name = stripHtml(aMatch[2]);
          if (
            name.length >= 2 &&
            name.length <= 40 &&
            !/edit|map|category|file:/i.test(name) &&
            !curatedPlaceNames.includes(name)
          ) {
            curatedPlaceNames.push(name);
          }
        }
      }
    };

    extractLinkedItems(citiesHtml);
    extractLinkedItems(otherHtml);

    // Parse Activities from "Do" and "See"
    const extractActivitiesFromHtml = (html: string, limit: number) => {
      const liMatches = html.match(/<li[\s\S]*?<\/li>/gi) ?? [];
      let count = 0;
      for (const li of liMatches) {
        if (count >= limit) break;
        const clean = stripHtml(li);
        if (clean.length < 25) continue;

        // Try to get bold/listing name as title
        const boldMatch =
          li.match(/class="listing-name"[^>]*>([\s\S]*?)<\/span>/i) ||
          li.match(/<b>([\s\S]*?)<\/b>/i) ||
          li.match(/<a[^>]*>([^<]+)<\/a>/i);

        let actTitle = boldMatch ? stripHtml(boldMatch[1]) : '';
        if (!actTitle || actTitle.length < 3 || actTitle.length > 55) {
          actTitle = clean.split(/[.—–:-]/)[0].trim().slice(0, 48);
        }
        if (!actTitle || /edit|updated/i.test(actTitle)) continue;

        const desc = clean
          .replace(actTitle, '')
          .replace(/^[\s:—–\-.,]+/, '')
          .slice(0, 145);

        if (
          !activities.some(
            (a) => a.title.toLowerCase() === actTitle.toLowerCase()
          )
        ) {
          activities.push({
            id: `wv_${activities.length}_${actTitle.toLowerCase().replace(/\W+/g, '')}`,
            title: actTitle,
            category: classifyActivity(`${actTitle} ${desc}`),
            description:
              desc.length > 15
                ? desc + (clean.length > 160 ? '…' : '')
                : `Popular experience in ${placeName}.`,
            source: 'wikivoyage',
          });
          count++;
        }
      }
    };

    extractActivitiesFromHtml(doHtml, 6);
    if (activities.length < 4) {
      extractActivitiesFromHtml(seeHtml, 4);
    }

    return {
      url: pageUrl,
      curatedPlaceNames: curatedPlaceNames.slice(0, 12),
      activities: activities.slice(0, 8),
    };
  } catch {
    return empty;
  }
}

// ---------------------------------------------------------------------------
// 5. HIGH-RES PHOTO GALLERY (Wikimedia Commons API, zero API key)
// ---------------------------------------------------------------------------

interface CommonsPage {
  pageid: number;
  title: string;
  imageinfo?: Array<{
    url: string;
    thumburl?: string;
    descriptionurl?: string;
    mime?: string;
    width?: number;
    height?: number;
    extmetadata?: {
      Artist?: { value: string };
      LicenseShortName?: { value: string };
      ObjectName?: { value: string };
    };
  }>;
}

function isGoodPhotoTitle(title: string): boolean {
  const lower = title.toLowerCase();
  if (
    lower.endsWith('.svg') ||
    lower.endsWith('.ogv') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.pdf') ||
    lower.endsWith('.tif') ||
    lower.endsWith('.tiff')
  ) {
    return false;
  }
  if (
    /flag|coat of arms|emblem|seal|locator|map|district|logo|icon|diagram|signature|blank|chart|graph/i.test(
      lower
    )
  ) {
    return false;
  }
  return true;
}

async function fetchWikimediaPhotos(
  place: PlaceSearchResult,
  heroImage?: string,
  heroThumb?: string
): Promise<PhotoItem[]> {
  const photos: PhotoItem[] = [];
  const seenUrls = new Set<string>();

  if (heroImage || heroThumb) {
    const thumb = heroThumb || heroImage!;
    const full = heroImage || heroThumb!;
    seenUrls.add(thumb);
    seenUrls.add(full);
    photos.push({
      id: 'hero_wiki',
      url: full,
      thumbUrl: thumb,
      title: `${place.name} — Featured View`,
      license: 'Wikimedia Commons',
    });
  }

  const queries = [
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      `${place.name} landscape OR view OR tourism`
    )}&gsrnamespace=6&gsrlimit=14&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=900&format=json&origin=*`,
    `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${place.lat}|${place.lng}&ggsradius=10000&ggslimit=12&ggsnamespace=6&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=900&format=json&origin=*`,
  ];

  const responses = await Promise.allSettled(
    queries.map((u) => fetch(u).then((r) => (r.ok ? r.json() : null)))
  );

  for (const res of responses) {
    if (res.status !== 'fulfilled' || !res.value) continue;
    const pages = (res.value as { query?: { pages?: Record<string, CommonsPage> } })
      .query?.pages;
    if (!pages) continue;

    for (const page of Object.values(pages)) {
      if (!isGoodPhotoTitle(page.title)) continue;
      const info = page.imageinfo?.[0];
      if (!info?.url) continue;
      if (info.mime && !info.mime.startsWith('image/jpeg') && !info.mime.startsWith('image/png')) {
        continue;
      }
      if ((info.width ?? 0) < 500 || (info.height ?? 0) < 350) continue;

      const thumb = info.thumburl || info.url;
      if (seenUrls.has(thumb) || seenUrls.has(info.url)) continue;
      seenUrls.add(thumb);
      seenUrls.add(info.url);

      const cleanTitle = page.title
        .replace(/^File:/i, '')
        .replace(/\.[a-z]+$/i, '')
        .replace(/_/g, ' ');

      const rawAuthor = info.extmetadata?.Artist?.value;
      const author = rawAuthor ? stripHtml(rawAuthor).slice(0, 40) : undefined;
      const license = info.extmetadata?.LicenseShortName?.value;

      photos.push({
        id: `cm_${page.pageid}`,
        url: info.url,
        thumbUrl: thumb,
        title: cleanTitle,
        author,
        license,
        sourceUrl: info.descriptionurl,
      });

      if (photos.length >= 10) break;
    }
    if (photos.length >= 10) break;
  }

  return photos;
}

// ---------------------------------------------------------------------------
// 6. OPEN-DATA TOP SPOTS DISCOVERY & PROMINENCE RANKING
// ---------------------------------------------------------------------------

interface WikiGeoPage {
  pageid: number;
  title: string;
  coordinates?: Array<{ lat: number; lon: number }>;
  thumbnail?: { source: string };
  extract?: string;
  langlinks?: Array<{ lang: string }>;
}

async function resolveWikiSpotByTitles(
  titles: string[],
  center: GeoPoint,
  regionContext?: string
): Promise<TopSpot[]> {
  if (titles.length === 0) return [];
  const results: TopSpot[] = [];

  // Query in one batch via Wikipedia API
  const queryTitles = titles.slice(0, 12).join('|');
  try {
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
        queryTitles
      )}&redirects=1&prop=coordinates|pageimages|extracts|langlinks&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail&pithumbsize=420&lllimit=50&format=json&origin=*`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { pages?: Record<string, WikiGeoPage> };
    };
    const pages = Object.values(data.query?.pages ?? {});

    for (const p of pages) {
      if (!p.coordinates?.[0]) continue;
      const { lat, lon } = p.coordinates[0];
      const dist = haversineKm(center, { lat, lng: lon });
      // Ensure resolved place is actually in the ballpark of the searched region (< 600km)
      if (dist > 600) continue;

      const langCount = p.langlinks?.length ?? 0;
      const score = 100 + langCount * 2 + (p.thumbnail ? 25 : 0);

      results.push({
        id: `wvspot_${p.pageid}`,
        name: p.title.replace(/,.*$/, '').trim(),
        lat,
        lng: lon,
        summary:
          (p.extract ? cleanProse(p.extract).slice(0, 160) : '') ||
          `Top curated destination in ${regionContext || 'this region'}.`,
        thumbnailUrl: p.thumbnail?.source,
        badge: 'Wikivoyage Pick',
        prominenceScore: score,
        distanceKm: dist,
        wikiTitle: p.title,
      });
    }
  } catch {
    // Ignore batch failures
  }
  return results;
}

async function fetchNearbyWikiSpots(
  place: PlaceSearchResult,
  radiusMeters: number
): Promise<TopSpot[]> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${place.lat}|${place.lng}&ggsradius=${Math.min(
        10000,
        radiusMeters
      )}&ggslimit=20&prop=coordinates|pageimages|extracts|langlinks&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail&pithumbsize=420&lllimit=50&format=json&origin=*`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { pages?: Record<string, WikiGeoPage> };
    };
    const pages = Object.values(data.query?.pages ?? {});
    const spots: TopSpot[] = [];

    for (const p of pages) {
      if (!p.coordinates?.[0]) continue;
      if (p.title.toLowerCase() === place.name.toLowerCase()) continue;
      if (/airport|station|school|college|hospital|election|constituency|district$/i.test(p.title)) {
        continue;
      }

      const { lat, lon } = p.coordinates[0];
      const dist = haversineKm(place, { lat, lng: lon });
      const langCount = p.langlinks?.length ?? 0;
      const score = langCount * 3 + (p.thumbnail ? 30 : 0) + (p.extract ? 10 : 0);

      const badge =
        langCount >= 18
          ? 'Iconic Landmark'
          : langCount >= 6
            ? 'Top Attraction'
            : 'Local Gem';

      spots.push({
        id: `wiki_${p.pageid}`,
        name: p.title,
        lat,
        lng: lon,
        summary:
          (p.extract ? cleanProse(p.extract).slice(0, 160) : '') ||
          `Notable destination near ${place.name}.`,
        thumbnailUrl: p.thumbnail?.source,
        badge,
        prominenceScore: score,
        distanceKm: dist,
        wikiTitle: p.title,
      });
    }
    return spots;
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// 7. STREET-LEVEL IMAGERY (KartaView Open API, zero API key)
// ---------------------------------------------------------------------------

export async function fetchKartaViewStreetPhotos(
  lat: number,
  lng: number,
  radiusMeters = 3500
): Promise<StreetPhotoItem[]> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const url =
      `https://api.openstreetcam.org/2.0/photo/?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}` +
      `&radius=${radiusMeters}&itemsPerPage=8&page=1`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return [];

    const json = (await res.json()) as {
      result?: {
        data?: Array<{
          id: string | number;
          lat: string | number;
          lng: string | number;
          heading?: string | number;
          shotDate?: string;
          fileurlTh?: string;
          fileurlLTh?: string;
          fileurlProc?: string;
          fileurl?: string;
        }>;
      };
    };

    const raw = json.result?.data ?? [];
    const items: StreetPhotoItem[] = [];
    for (const p of raw) {
      const thumbUrl = p.fileurlLTh || p.fileurlTh || p.fileurlProc || p.fileurl;
      const fullUrl = p.fileurlProc || p.fileurl || p.fileurlLTh || p.fileurlTh;
      if (!thumbUrl || !fullUrl) continue;
      items.push({
        id: `kv_${p.id}`,
        thumbUrl,
        fullUrl,
        lat: Number(p.lat),
        lng: Number(p.lng),
        heading: p.heading !== undefined ? Math.round(Number(p.heading)) : undefined,
        capturedAt: p.shotDate ? p.shotDate.split(' ')[0] : undefined,
        source: 'kartaview',
      });
    }
    return items.slice(0, 8);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// 8. ROAD, WALKING & MULTI-STOP ROUTING (OSRM Public API, zero API key)
// ---------------------------------------------------------------------------

export async function fetchRoadRoute(
  from: GeoPoint,
  to: GeoPoint,
  profile: 'driving' | 'foot' = 'driving'
): Promise<{ coords: [number, number][]; distanceKm: number; durationHours: number } | null> {
  const approxDist = haversineKm(from, to);
  if (profile === 'driving' && approxDist > 3000) return null;
  if (profile === 'foot' && approxDist > 30) return null;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    const url = `https://router.project-osrm.org/route/v1/${profile}/${from.lng.toFixed(
      5
    )},${from.lat.toFixed(5)};${to.lng.toFixed(5)},${to.lat.toFixed(
      5
    )}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
      }>;
    };
    const route = data.routes?.[0];
    if (!route?.geometry?.coordinates?.length) return null;
    return {
      coords: route.geometry.coordinates,
      distanceKm: route.distance / 1000,
      durationHours: route.duration / 3600,
    };
  } catch {
    return null;
  }
}

export async function fetchMultiStopTripRoute(
  tripId: string,
  tripName: string,
  stops: TripStop[]
): Promise<MultiStopRouteOverlay | null> {
  if (stops.length < 2) return null;

  const elevationsPromise = fetchStopElevations(stops);

  // Attempt single OSRM multi-waypoint driving route
  try {
    const coordsParam = stops
      .map((s) => `${s.lng.toFixed(5)},${s.lat.toFixed(5)}`)
      .join(';');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const url = `https://router.project-osrm.org/route/v1/driving/${coordsParam}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          geometry: { coordinates: [number, number][] };
          legs?: Array<{ distance: number; duration: number }>;
        }>;
      };
      const route = data.routes?.[0];
      if (route?.geometry?.coordinates?.length) {
        const elevationsM = await elevationsPromise;
        return {
          tripId,
          tripName,
          stops,
          coords: route.geometry.coordinates,
          totalDistanceKm: route.distance / 1000,
          totalDurationHours: route.duration / 3600,
          isRoadRoute: true,
          legs: (route.legs ?? []).map((leg) => ({
            distanceKm: leg.distance / 1000,
            durationHours: leg.duration / 3600,
          })),
          elevationsM,
        };
      }
    }
  } catch {
    // Fallback to chained great-circle arcs below
  }

  // Fallback: chained great-circle arcs across stops (works across oceans/islands)
  const allCoords: [number, number][] = [];
  const legs: Array<{ distanceKm: number; durationHours: number }> = [];
  let totalDistanceKm = 0;
  let totalDurationHours = 0;

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    const dist = haversineKm(a, b);
    const hrs = estimateFlightHours(dist);
    totalDistanceKm += dist;
    totalDurationHours += hrs;
    legs.push({ distanceKm: dist, durationHours: hrs });
    const arc = buildGreatCircleArc(a, b, 36);
    if (i > 0) arc.shift();
    allCoords.push(...arc);
  }

  const elevationsM = await elevationsPromise;
  return {
    tripId,
    tripName,
    stops,
    coords: allCoords,
    totalDistanceKm,
    totalDurationHours,
    isRoadRoute: false,
    legs,
    elevationsM,
  };
}

// ---------------------------------------------------------------------------
// 9. "HOW TO REACH" NEAREST AIRPORTS & TRAIN STATIONS (Photon + Overpass, zero key)
// ---------------------------------------------------------------------------

async function fetchPhotonTransit(
  lat: number,
  lng: number,
  queryWord: 'airport' | 'train station',
  kind: 'airport' | 'train'
): Promise<TransportHub[]> {
  try {
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(queryWord)}&lat=${lat.toFixed(
        4
      )}&lon=${lng.toFixed(4)}&limit=8&lang=en`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { features?: PhotonFeature[] };
    const hubs: TransportHub[] = [];
    const seen = new Set<string>();

    for (const f of data.features ?? []) {
      const name = f.properties.name;
      if (!name) continue;
      const [hLng, hLat] = f.geometry.coordinates;
      const distKm = haversineKm({ lat, lng }, { lat: hLat, lng: hLng });
      const maxDist = kind === 'airport' ? 350 : 120;
      if (distKm > maxDist) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      hubs.push({
        id: `ph_${kind}_${f.properties.osm_id || key}`,
        name,
        kind,
        lat: hLat,
        lng: hLng,
        distanceKm: distKm,
        estDriveHours: Math.max(0.15, (distKm * 1.25) / 45),
      });
    }
    return hubs.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 3);
  } catch {
    return [];
  }
}

export async function fetchTransportHubs(
  lat: number,
  lng: number
): Promise<TransportHub[]> {
  // Fast geo-biased Photon lookup (typically <250ms)
  const [airports, trains] = await Promise.all([
    fetchPhotonTransit(lat, lng, 'airport', 'airport'),
    fetchPhotonTransit(lat, lng, 'train station', 'train'),
  ]);

  if (airports.length > 0 || trains.length > 0) {
    return [...airports, ...trains];
  }

  // Fallback to Overpass API with tighter radius
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    const query = `
      [out:json][timeout:5];
      (
        node["aeroway"="aerodrome"]["name"](around:120000,${lat.toFixed(4)},${lng.toFixed(4)});
        node["railway"="station"]["name"](around:50000,${lat.toFixed(4)},${lng.toFixed(4)});
      );
      out 16;
    `;
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return [];

    const data = (await res.json()) as {
      elements?: Array<{
        id: number;
        lat?: number;
        lon?: number;
        tags?: {
          name?: string;
          'name:en'?: string;
          iata?: string;
          aeroway?: string;
        };
      }>;
    };

    const ovAirports: TransportHub[] = [];
    const ovTrains: TransportHub[] = [];
    for (const el of data.elements ?? []) {
      const name = el.tags?.['name:en'] || el.tags?.name;
      if (typeof el.lat !== 'number' || typeof el.lon !== 'number' || !name) {
        continue;
      }
      const distKm = haversineKm({ lat, lng }, { lat: el.lat, lng: el.lon });
      const isAirport = el.tags?.aeroway === 'aerodrome';
      const hub: TransportHub = {
        id: `hub_${el.id}`,
        name,
        kind: isAirport ? 'airport' : 'train',
        code: el.tags?.iata,
        lat: el.lat,
        lng: el.lon,
        distanceKm: distKm,
        estDriveHours: Math.max(0.15, (distKm * 1.25) / 45),
      };
      if (isAirport) ovAirports.push(hub);
      else ovTrains.push(hub);
    }

    ovAirports.sort((a, b) => a.distanceKm - b.distanceKm);
    ovTrains.sort((a, b) => a.distanceKm - b.distanceKm);
    return [...ovAirports.slice(0, 3), ...ovTrains.slice(0, 3)];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// 10. MASTER DESTINATION INTELLIGENCE AGGREGATOR (Cached in IndexedDB)
// ---------------------------------------------------------------------------

export async function getDestinationIntel(
  place: PlaceSearchResult
): Promise<DestinationIntel> {
  const cacheKey = `dest_v3:${place.name.toLowerCase()}:${place.lat.toFixed(2)},${place.lng.toFixed(2)}`;
  const cached = await getCachedDestination(cacheKey);
  if (cached && Array.isArray(cached.streetPhotos)) {
    // Refresh live weather quietly if older than 1 hour
    if (Date.now() - cached.fetchedAt > 60 * 60 * 1000) {
      fetchWeather(place.lat, place.lng).then((freshWeather) => {
        if (freshWeather) {
          setCachedDestination(cacheKey, {
            ...cached,
            weather: freshWeather,
            fetchedAt: Date.now(),
          });
        }
      });
    }
    return cached;
  }

  const [wikiRes, wvRes, weatherRes] = await Promise.allSettled([
    fetchWikipediaSummary(place),
    fetchWikivoyageGuide(place.name),
    fetchWeather(place.lat, place.lng),
  ]);

  const wiki = wikiRes.status === 'fulfilled' ? wikiRes.value : null;
  const wv =
    wvRes.status === 'fulfilled'
      ? wvRes.value
      : { curatedPlaceNames: [], activities: [] };
  const weather = weatherRes.status === 'fulfilled' ? weatherRes.value : undefined;

  // Fetch photos, street-level imagery + top spots in parallel
  const [photosRes, streetRes, curatedSpotsRes, geoSpotsRes] =
    await Promise.allSettled([
      fetchWikimediaPhotos(place, wiki?.heroImage, wiki?.heroThumb),
      fetchKartaViewStreetPhotos(place.lat, place.lng),
      resolveWikiSpotByTitles(wv.curatedPlaceNames, place, place.name),
      fetchNearbyWikiSpots(place, 10000),
    ]);

  const photos = photosRes.status === 'fulfilled' ? photosRes.value : [];
  const streetPhotos = streetRes.status === 'fulfilled' ? streetRes.value : [];
  const curatedSpots =
    curatedSpotsRes.status === 'fulfilled' ? curatedSpotsRes.value : [];
  const geoSpots = geoSpotsRes.status === 'fulfilled' ? geoSpotsRes.value : [];

  // Merge & deduplicate top spots by name, prioritizing Wikivoyage curated picks
  const spotMap = new Map<string, TopSpot>();
  for (const s of [...curatedSpots, ...geoSpots]) {
    const key = s.name.toLowerCase();
    const existing = spotMap.get(key);
    if (!existing || s.prominenceScore > existing.prominenceScore) {
      spotMap.set(key, s);
    }
  }

  const topSpots = Array.from(spotMap.values())
    .sort((a, b) => b.prominenceScore - a.prominenceScore)
    .slice(0, 10);

  const summary =
    wiki?.extract ||
    `${place.name} is a scenic destination waiting to be explored. Discover its top viewpoints, local culture, and nearby routes on the 3D map.`;

  const combinedText = `${summary} ${wv.activities
    .map((a) => `${a.title} ${a.description}`)
    .join(' ')}`;
  const famousFor = extractFamousTags(combinedText, place.placeKind);

  // Build fallback visual activities if Wikivoyage had sparse "Do" entries
  let activities = wv.activities;
  if (activities.length < 3) {
    const derivedFromSpots: ActivityItem[] = topSpots.slice(0, 5).map((s) => ({
      id: `spot_act_${s.id}`,
      title: `Explore ${s.name}`,
      category: classifyActivity(`${s.name} ${s.summary}`),
      description: s.summary,
      source: 'curated',
      lat: s.lat,
      lng: s.lng,
    }));
    activities = [...activities, ...derivedFromSpots].slice(0, 6);
  }

  const intel: DestinationIntel = {
    place,
    summary,
    famousFor,
    heroImage: photos[0]?.thumbUrl || wiki?.heroThumb || wiki?.heroImage,
    photos,
    streetPhotos,
    topSpots,
    activities,
    weather,
    wikiUrl: wiki?.pageUrl,
    wikivoyageUrl: wv.url,
    fetchedAt: Date.now(),
  };

  await setCachedDestination(cacheKey, intel);
  return intel;
}
