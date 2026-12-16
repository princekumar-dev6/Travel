import React, { useCallback, useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Compass,
  Eye,
  Globe,
  Layers,
  MapPin,
  Mountain,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  JourneyInfo,
  MapStyleMode,
  MultiStopRouteOverlay,
  PlaceSearchResult,
  TopSpot,
  TripStop,
} from '../types/travel';
import { formatDistance } from '../utils/geo';

export interface VisitedGlobePin {
  placeId: string;
  name: string;
  country?: string;
  lat: number;
  lng: number;
}

interface WorldMap3DProps {
  mapStyle: MapStyleMode;
  onChangeMapStyle: (mode: MapStyleMode) => void;
  selectedPlace: PlaceSearchResult | null;
  topSpots: TopSpot[];
  activeSpotId: string | null;
  journey: JourneyInfo | null;
  tripRoute: MultiStopRouteOverlay | null;
  tourFocusStop: TripStop | null;
  visitedPins: VisitedGlobePin[];
  onSelectTopSpot: (spot: TopSpot) => void;
  onSelectTripStop: (stop: TripStop) => void;
  onSelectVisitedPin: (pin: VisitedGlobePin) => void;
  onResetGlobe: () => void;
}

function buildSatelliteStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    projection: { type: 'globe' },
    sky: {
      'sky-color': '#030b1c',
      'sky-horizon-blend': 0.55,
      'horizon-color': '#2563eb',
      'horizon-fog-blend': 0.65,
      'fog-color': '#0b1730',
      'fog-ground-blend': 0.2,
    },
    sources: {
      satellite: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: 'Imagery © Esri, Earthstar Geographics',
      },
      labels: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: 'Labels © Esri',
      },
      terrainDem: {
        type: 'raster-dem',
        tiles: [
          'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
        ],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 14,
      },
    },
    layers: [
      {
        id: 'satellite-layer',
        type: 'raster',
        source: 'satellite',
        paint: {
          'raster-saturation': 0.1,
          'raster-contrast': 0.06,
        },
      },
      {
        id: 'labels-layer',
        type: 'raster',
        source: 'labels',
        paint: {
          'raster-opacity': 0.92,
        },
      },
    ],
    terrain: {
      source: 'terrainDem',
      exaggeration: 1.55,
    },
  };
}

const EXPLORER_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

function computeBearingDeg(
  from: [number, number],
  to: [number, number]
): number {
  const rad = Math.PI / 180;
  const lat1 = from[1] * rad;
  const lat2 = to[1] * rad;
  const dLng = (to[0] - from[0]) * rad;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export const WorldMap3D: React.FC<WorldMap3DProps> = ({
  mapStyle,
  onChangeMapStyle,
  selectedPlace,
  topSpots,
  activeSpotId,
  journey,
  tripRoute,
  tourFocusStop,
  visitedPins,
  onSelectTopSpot,
  onSelectTripStop,
  onSelectVisitedPin,
  onResetGlobe,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const tripMarkersRef = useRef<maplibregl.Marker[]>([]);
  const visitedMarkersRef = useRef<maplibregl.Marker[]>([]);
  const originMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destMarkerRef = useRef<maplibregl.Marker | null>(null);
  const vehicleMarkerRef = useRef<maplibregl.Marker | null>(null);
  const vehicleFrameRef = useRef<number | null>(null);
  const orbitFrameRef = useRef<number | null>(null);
  const spinFrameRef = useRef<number | null>(null);
  const userInteractedRef = useRef(false);

  const [isOrbiting, setIsOrbiting] = useState(false);
  const [terrainEnabled, setTerrainEnabled] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [hoveredSpot, setHoveredSpot] = useState<TopSpot | null>(null);
  const [viewportTick, setViewportTick] = useState(0);

  const applyTerrainAndGlobe = useCallback(
    (map: maplibregl.Map, enable3d: boolean) => {
      try {
        map.setProjection({ type: 'globe' });
      } catch {
        // Older GPU fallback
      }

      if (!map.getSource('terrainDem')) {
        map.addSource('terrainDem', {
          type: 'raster-dem',
          tiles: [
            'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
          ],
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: 14,
        });
      }

      if (enable3d) {
        map.setTerrain({ source: 'terrainDem', exaggeration: 1.55 });
      } else {
        map.setTerrain(null);
      }
    },
    []
  );

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style:
        mapStyle === 'satellite3d' ? buildSatelliteStyle() : EXPLORER_STYLE_URL,
      center: [78.96, 22.5],
      zoom: 2.15,
      pitch: 14,
      bearing: 0,
      maxPitch: 78,
      attributionControl: { compact: true },
    });

    mapRef.current = map;

    map.on('style.load', () => {
      applyTerrainAndGlobe(map, terrainEnabled);
      setMapReady(true);
    });

    map.on('zoomend', () => setViewportTick((t) => t + 1));
    map.on('moveend', () => setViewportTick((t) => t + 1));

    const stopAutoSpin = () => {
      userInteractedRef.current = true;
      if (spinFrameRef.current) {
        cancelAnimationFrame(spinFrameRef.current);
        spinFrameRef.current = null;
      }
    };

    map.on('mousedown', stopAutoSpin);
    map.on('touchstart', stopAutoSpin);
    map.on('wheel', stopAutoSpin);

    const spinGlobe = () => {
      if (!mapRef.current || userInteractedRef.current) return;
      if (map.getZoom() < 3.5) {
        const center = map.getCenter();
        center.lng -= 0.04;
        map.jumpTo({ center });
      }
      spinFrameRef.current = requestAnimationFrame(spinGlobe);
    };
    spinFrameRef.current = requestAnimationFrame(spinGlobe);

    return () => {
      if (spinFrameRef.current) cancelAnimationFrame(spinFrameRef.current);
      if (orbitFrameRef.current) cancelAnimationFrame(orbitFrameRef.current);
      if (vehicleFrameRef.current) cancelAnimationFrame(vehicleFrameRef.current);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch map style dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    setMapReady(false);
    map.setStyle(
      mapStyle === 'satellite3d' ? buildSatelliteStyle() : EXPLORER_STYLE_URL
    );
  }, [mapStyle]);

  // Toggle 3D terrain elevation
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    applyTerrainAndGlobe(map, terrainEnabled);
  }, [terrainEnabled, mapReady, applyTerrainAndGlobe]);

  // Camera orbit animation around selected destination
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!isOrbiting) {
      if (orbitFrameRef.current) {
        cancelAnimationFrame(orbitFrameRef.current);
        orbitFrameRef.current = null;
      }
      return;
    }

    const animateOrbit = () => {
      if (!mapRef.current) return;
      const bearing = (map.getBearing() + 0.18) % 360;
      map.setBearing(bearing);
      orbitFrameRef.current = requestAnimationFrame(animateOrbit);
    };
    orbitFrameRef.current = requestAnimationFrame(animateOrbit);

    return () => {
      if (orbitFrameRef.current) {
        cancelAnimationFrame(orbitFrameRef.current);
        orbitFrameRef.current = null;
      }
    };
  }, [isOrbiting]);

  // Fly to selected destination
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlace) return;

    userInteractedRef.current = true;
    setIsOrbiting(false);
    setHoveredSpot(null);

    if (selectedPlace.placeKind === 'region' && selectedPlace.bbox) {
      const [minLng, minLat, maxLng, maxLat] = selectedPlace.bbox;
      const w = containerRef.current?.clientWidth ?? 1280;
      const h = containerRef.current?.clientHeight ?? 800;
      const isMobile = w < 768;
      const leftPad = isMobile ? 28 : w > 1024 ? 420 : 380;
      const rightPad = isMobile ? 28 : 60;
      const topPad = isMobile ? 110 : Math.min(100, Math.floor(h * 0.14));
      const bottomPad = isMobile
        ? Math.floor(h * 0.52)
        : Math.min(120, Math.floor(h * 0.16));

      try {
        map.fitBounds(
          [
            [minLng, minLat],
            [maxLng, maxLat],
          ],
          {
            padding: {
              top: topPad,
              bottom: bottomPad,
              left: leftPad,
              right: rightPad,
            },
            pitch: 46,
            bearing: -12,
            duration: 2400,
            maxZoom: 10.5,
          }
        );
      } catch {
        map.flyTo({
          center: [selectedPlace.lng, selectedPlace.lat],
          zoom: 7.8,
          pitch: 46,
          bearing: -12,
          speed: 1.15,
          essential: true,
        });
      }
    } else {
      map.flyTo({
        center: [selectedPlace.lng, selectedPlace.lat],
        zoom: selectedPlace.placeKind === 'landmark' ? 13.4 : 11.8,
        pitch: 58,
        bearing: -18,
        speed: 1.15,
        curve: 1.5,
        essential: true,
      });
    }
  }, [selectedPlace]);

  // Draw Journey Arc / Road / Walk Route + Animated Gliding Vehicle Marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    originMarkerRef.current?.remove();
    originMarkerRef.current = null;
    destMarkerRef.current?.remove();
    destMarkerRef.current = null;
    vehicleMarkerRef.current?.remove();
    vehicleMarkerRef.current = null;
    if (vehicleFrameRef.current) {
      cancelAnimationFrame(vehicleFrameRef.current);
      vehicleFrameRef.current = null;
    }

    if (map.getLayer('journey-line-glow')) map.removeLayer('journey-line-glow');
    if (map.getLayer('journey-line-main')) map.removeLayer('journey-line-main');
    if (map.getSource('journey-route')) map.removeSource('journey-route');

    if (!journey) return;

    const coords =
      journey.activeMode === 'walk' && journey.walkCoords?.length
        ? journey.walkCoords
        : journey.activeMode === 'road' && journey.roadCoords?.length
          ? journey.roadCoords
          : journey.arcCoords;

    const lineGlowColor =
      journey.activeMode === 'walk'
        ? '#c084fc'
        : journey.activeMode === 'road'
          ? '#34d399'
          : '#38bdf8';
    const lineMainColor =
      journey.activeMode === 'walk'
        ? '#e9d5ff'
        : journey.activeMode === 'road'
          ? '#6ee7b7'
          : '#7dd3fc';

    map.addSource('journey-route', {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: coords,
        },
      },
    });

    map.addLayer({
      id: 'journey-line-glow',
      type: 'line',
      source: 'journey-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': lineGlowColor,
        'line-width': 9,
        'line-opacity': 0.28,
        'line-blur': 6,
      },
    });

    map.addLayer({
      id: 'journey-line-main',
      type: 'line',
      source: 'journey-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': lineMainColor,
        'line-width': 3.2,
        'line-dasharray':
          journey.activeMode === 'road'
            ? [1, 0]
            : journey.activeMode === 'walk'
              ? [1, 1.6]
              : [2, 1.8],
      },
    });

    // Origin marker
    const originEl = document.createElement('div');
    originEl.className = 'flex items-center gap-1.5 pointer-events-none';
    originEl.innerHTML = `
      <div class="w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white shadow-lg"></div>
      <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-950/85 text-emerald-300 border border-emerald-400/40 backdrop-blur-md shadow">
        ${journey.origin.name.split(',')[0]}
      </span>
    `;
    originMarkerRef.current = new maplibregl.Marker({
      element: originEl,
      anchor: 'left',
    })
      .setLngLat([journey.origin.lng, journey.origin.lat])
      .addTo(map);

    // Destination center marker
    const destEl = document.createElement('div');
    destEl.className = 'flex flex-col items-center pointer-events-none';
    destEl.innerHTML = `
      <div class="px-2.5 py-1 rounded-full text-xs font-bold bg-sky-500 text-slate-950 shadow-lg shadow-sky-500/40 whitespace-nowrap mb-1">
        ${journey.destination.name}
      </div>
      <div class="w-4 h-4 rounded-full bg-sky-400 border-2 border-white pin-pulse"></div>
    `;
    destMarkerRef.current = new maplibregl.Marker({
      element: destEl,
      anchor: 'bottom',
    })
      .setLngLat([journey.destination.lng, journey.destination.lat])
      .addTo(map);

    // Animated Gliding Plane / Car / Walker Marker along route
    if (coords.length >= 2) {
      const vehEl = document.createElement('div');
      vehEl.className = 'pointer-events-none flex items-center justify-center';
      if (journey.activeMode === 'arc') {
        vehEl.innerHTML = `<div class="w-7 h-7 rounded-full bg-sky-400/25 border border-sky-300/70 backdrop-blur-sm flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.8)]"><svg viewBox="0 0 24 24" class="w-4 h-4 text-white fill-current"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg></div>`;
      } else if (journey.activeMode === 'road') {
        vehEl.innerHTML = `<div class="w-4 h-4 rounded-full bg-emerald-300 border-2 border-white shadow-[0_0_16px_rgba(52,211,153,0.95)]"></div>`;
      } else {
        vehEl.innerHTML = `<div class="w-4 h-4 rounded-full bg-purple-300 border-2 border-white shadow-[0_0_14px_rgba(192,132,252,0.95)]"></div>`;
      }

      const vMarker = new maplibregl.Marker({
        element: vehEl,
        anchor: 'center',
      })
        .setLngLat(coords[0])
        .addTo(map);
      vehicleMarkerRef.current = vMarker;

      const durationMs = 6800;
      const startTime = performance.now();

      const stepVehicle = (now: number) => {
        if (!vehicleMarkerRef.current || coords.length < 2) return;
        const progress = ((now - startTime) % durationMs) / durationMs;
        const exactIdx = progress * (coords.length - 1);
        const i0 = Math.min(coords.length - 1, Math.max(0, Math.floor(exactIdx)));
        const i1 = Math.min(coords.length - 1, i0 + 1);
        const p0 = coords[i0];
        const p1 = coords[i1];
        if (!p0 || !p1) return;
        const frac = exactIdx - i0;

        const lng = p0[0] + (p1[0] - p0[0]) * frac;
        const lat = p0[1] + (p1[1] - p0[1]) * frac;
        vMarker.setLngLat([lng, lat]);

        if (journey.activeMode === 'arc' && i1 > i0) {
          const deg = computeBearingDeg(p0, p1);
          const svg = vehEl.querySelector('svg');
          if (svg) svg.style.transform = `rotate(${deg}deg)`;
        }

        vehicleFrameRef.current = requestAnimationFrame(stepVehicle);
      };
      vehicleFrameRef.current = requestAnimationFrame(stepVehicle);
    }

    return () => {
      if (vehicleFrameRef.current) {
        cancelAnimationFrame(vehicleFrameRef.current);
        vehicleFrameRef.current = null;
      }
      vehicleMarkerRef.current?.remove();
      vehicleMarkerRef.current = null;
    };
  }, [journey, mapReady]);

  // Render Smart-Decluttered Top-Spot Photo Bubble Markers + Hover Previews
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // Spatial pixel decluttering so overlapping labels stay gallery-clean
    const placedPixels: Array<{ x: number; y: number }> = [];
    const sorted = [...topSpots].sort((a, b) => {
      if (a.id === activeSpotId) return -1;
      if (b.id === activeSpotId) return 1;
      return b.prominenceScore - a.prominenceScore;
    });

    for (const spot of sorted) {
      const pt = map.project([spot.lng, spot.lat]);
      const collides =
        spot.id !== activeSpotId &&
        placedPixels.some(
          (p) => Math.abs(p.x - pt.x) < 110 && Math.abs(p.y - pt.y) < 40
        );
      if (collides) continue;
      placedPixels.push({ x: pt.x, y: pt.y });

      const isActive = spot.id === activeSpotId;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `group flex items-center gap-2 pr-2.5 pl-1 py-1 rounded-full transition-all duration-200 cursor-pointer border shadow-xl backdrop-blur-md ${
        isActive
          ? 'bg-sky-500 text-slate-950 border-white scale-110 z-20'
          : 'bg-slate-950/95 text-white border-white/25 hover:border-sky-400 hover:scale-105'
      }`;

      const thumbHtml = spot.thumbnailUrl
        ? `<img src="${spot.thumbnailUrl}" alt="" class="w-7 h-7 rounded-full object-cover border border-white/30 shrink-0" />`
        : `<div class="w-7 h-7 rounded-full bg-sky-500/30 flex items-center justify-center text-xs font-bold shrink-0">★</div>`;

      el.innerHTML = `
        ${thumbHtml}
        <span class="text-xs font-semibold max-w-[130px] truncate">${spot.name}</span>
      `;

      el.addEventListener('mouseenter', () => setHoveredSpot(spot));
      el.addEventListener('mouseleave', () =>
        setHoveredSpot((prev) => (prev?.id === spot.id ? null : prev))
      );
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        setHoveredSpot(null);
        onSelectTopSpot(spot);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([spot.lng, spot.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
    };
  }, [topSpots, activeSpotId, mapReady, viewportTick, onSelectTopSpot]);

  // Render Glowing Gold "Visited" Pins on the 3D Scratch Globe
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    visitedMarkersRef.current.forEach((m) => m.remove());
    visitedMarkersRef.current = [];

    if (selectedPlace || tripRoute) return; // Keep globe view clean when inspecting

    for (const pin of visitedPins) {
      const el = document.createElement('button');
      el.type = 'button';
      el.title = `Visited: ${pin.name}`;
      el.className =
        'flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/90 text-slate-950 border border-white/80 shadow-[0_0_18px_rgba(251,191,36,0.75)] text-[10px] font-bold hover:scale-110 transition cursor-pointer';
      el.innerHTML = `<span>★</span><span class="max-w-[90px] truncate">${pin.name}</span>`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectVisitedPin(pin);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      visitedMarkersRef.current.push(marker);
    }

    return () => {
      visitedMarkersRef.current.forEach((m) => m.remove());
      visitedMarkersRef.current = [];
    };
  }, [visitedPins, selectedPlace, tripRoute, mapReady, onSelectVisitedPin]);

  // Draw Multi-Stop Trip Route Overlay & Numbered Markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    tripMarkersRef.current.forEach((m) => m.remove());
    tripMarkersRef.current = [];

    if (map.getLayer('trip-route-glow')) map.removeLayer('trip-route-glow');
    if (map.getLayer('trip-route-main')) map.removeLayer('trip-route-main');
    if (map.getSource('trip-route')) map.removeSource('trip-route');

    if (!tripRoute || tripRoute.stops.length < 2) return;

    userInteractedRef.current = true;

    map.addSource('trip-route', {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: tripRoute.coords,
        },
      },
    });

    map.addLayer({
      id: 'trip-route-glow',
      type: 'line',
      source: 'trip-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#f59e0b',
        'line-width': 10,
        'line-opacity': 0.3,
        'line-blur': 6,
      },
    });

    map.addLayer({
      id: 'trip-route-main',
      type: 'line',
      source: 'trip-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#fcd34d',
        'line-width': 3.5,
        'line-dasharray': tripRoute.isRoadRoute ? [1, 0] : [2, 1.5],
      },
    });

    const bounds = new maplibregl.LngLatBounds();

    tripRoute.stops.forEach((stop, index) => {
      bounds.extend([stop.lng, stop.lat]);
      const isTourActive = tourFocusStop?.id === stop.id;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-full border shadow-xl backdrop-blur-md cursor-pointer transition ${
        isTourActive
          ? 'bg-amber-400 text-slate-950 border-white scale-110 z-30'
          : 'bg-slate-950/90 text-amber-200 border-amber-400/60 hover:scale-105'
      }`;
      el.innerHTML = `
        <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold ${
          isTourActive
            ? 'bg-slate-950 text-amber-300'
            : 'bg-amber-400 text-slate-950'
        }">${index + 1}</span>
        <span class="text-xs font-semibold max-w-[120px] truncate">${stop.name}</span>
      `;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectTripStop(stop);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map);
      tripMarkersRef.current.push(marker);
    });

    if (!tourFocusStop && !bounds.isEmpty()) {
      const w = containerRef.current?.clientWidth ?? 1280;
      const h = containerRef.current?.clientHeight ?? 800;
      const rightPad = w > 960 ? 360 : 40;
      const vertPad = Math.min(100, Math.floor(h * 0.14));
      try {
        map.fitBounds(bounds, {
          padding: {
            top: vertPad,
            bottom: vertPad,
            left: 60,
            right: rightPad,
          },
          pitch: 44,
          duration: 1800,
          maxZoom: 11,
        });
      } catch {
        const first = tripRoute.stops[0];
        map.flyTo({
          center: [first.lng, first.lat],
          zoom: 8,
          pitch: 44,
          duration: 1500,
        });
      }
    }

    return () => {
      tripMarkersRef.current.forEach((m) => m.remove());
      tripMarkersRef.current = [];
    };
  }, [tripRoute, tourFocusStop, mapReady, onSelectTripStop]);

  // Virtual Tour Cinematic Fly-To per stop
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tourFocusStop) return;
    userInteractedRef.current = true;
    map.flyTo({
      center: [tourFocusStop.lng, tourFocusStop.lat],
      zoom: 12.2,
      pitch: 60,
      bearing: ((tourFocusStop.orderIndex * 45) % 360) - 30,
      speed: 0.9,
      curve: 1.4,
      essential: true,
    });
  }, [tourFocusStop]);

  const handleResetView = () => {
    setIsOrbiting(false);
    setHoveredSpot(null);
    onResetGlobe();
    mapRef.current?.flyTo({
      center: [78.96, 22.5],
      zoom: 2.15,
      pitch: 14,
      bearing: 0,
      duration: 1800,
    });
  };

  return (
    <div className="relative w-full h-full starfield-bg">
      <div ref={containerRef} className="w-full h-full" />

      {/* Floating Photo Hover Preview Card on Map Pin Hover (Desktop/Tablet) */}
      {hoveredSpot && (
        <div className="hidden md:block fixed top-20 right-4 sm:right-20 z-30 w-64 rounded-2xl bg-slate-950/96 border border-sky-400/45 backdrop-blur-2xl shadow-2xl overflow-hidden pointer-events-none animate-fade-in">
          {hoveredSpot.thumbnailUrl ? (
            <img
              src={hoveredSpot.thumbnailUrl}
              alt={hoveredSpot.name}
              className="w-full h-28 object-cover"
            />
          ) : (
            <div className="w-full h-20 bg-gradient-to-br from-sky-950 to-slate-900 flex items-center justify-center">
              <MapPin className="w-5 h-5 text-sky-400" />
            </div>
          )}
          <div className="p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white truncate">
                {hoveredSpot.name}
              </span>
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 shrink-0">
                {hoveredSpot.badge}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 line-clamp-2 mt-1 leading-relaxed">
              {hoveredSpot.summary}
            </p>
            {typeof hoveredSpot.distanceKm === 'number' && (
              <div className="text-[10px] text-sky-300 mt-1.5 font-medium">
                {formatDistance(hoveredSpot.distanceKm)} · Click pin to fly
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Map & 3D Camera Controls (Top-Right on Mobile, Bottom-Right on Tablet/Desktop) */}
      <div className="absolute top-[112px] right-3 md:top-auto md:bottom-8 md:right-4 z-20 flex flex-col gap-1.5 md:gap-2">
        <div className="flex flex-col rounded-2xl bg-slate-950/95 border border-white/20 backdrop-blur-xl p-1.5 shadow-2xl gap-1">
          <div className="flex items-center rounded-xl bg-slate-900 border border-white/10 p-0.5">
            <button
              type="button"
              onClick={() => onChangeMapStyle('satellite3d')}
              title="Satellite Imagery View"
              className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                mapStyle === 'satellite3d'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Satellite</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMapStyle('explorer')}
              title="Explorer Vector Map View"
              className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                mapStyle === 'explorer'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <span className="hidden sm:inline">Map</span>
              <span className="sm:hidden">2D</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTerrainEnabled((v) => !v)}
            title="Toggle 3D Mountain Elevation"
            className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
              terrainEnabled
                ? 'bg-sky-500/20 text-sky-300'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Mountain className="w-4 h-4" />
            <span className="hidden sm:inline">3D Terrain</span>
          </button>

          {selectedPlace && (
            <>
              <button
                type="button"
                onClick={() => {
                  setIsOrbiting(false);
                  mapRef.current?.easeTo({
                    pitch: 62,
                    bearing: -20,
                    duration: 900,
                  });
                }}
                title="Scenic 3D Tilt View"
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 hover:bg-white/10 transition"
              >
                <Eye className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">Scenic Tilt</span>
              </button>

              <button
                type="button"
                onClick={() => setIsOrbiting((v) => !v)}
                title="360° Aerial Orbit"
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                  isOrbiting
                    ? 'bg-amber-500/25 text-amber-300'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <RotateCw
                  className={`w-4 h-4 ${isOrbiting ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">
                  {isOrbiting ? 'Orbiting' : '3D Orbit'}
                </span>
              </button>
            </>
          )}
        </div>

        <div className="flex flex-col rounded-2xl bg-slate-950/95 border border-white/20 backdrop-blur-xl p-1.5 shadow-2xl gap-1">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            title="Zoom In"
            className="hidden md:flex p-2 rounded-xl text-slate-200 hover:bg-white/10 transition justify-center"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            title="Zoom Out"
            className="hidden md:flex p-2 rounded-xl text-slate-200 hover:bg-white/10 transition justify-center"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsOrbiting(false);
              mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 700 });
            }}
            title="Top-Down North View"
            className="p-2 rounded-xl text-slate-200 hover:bg-white/10 transition flex justify-center"
          >
            <Compass className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            title="Back to Full 3D Globe"
            className="p-2 rounded-xl text-sky-400 hover:bg-sky-500/15 transition flex justify-center"
          >
            <Globe className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
