import type { MultiStopRouteOverlay, TripStop } from '../types/travel';
import { formatDistance, formatDuration } from './geo';

/**
 * Generates a high-resolution (1200x675) shareable PNG Travel Postcard directly on HTML5 Canvas.
 */
export function downloadTripPostcardPng(
  tripName: string,
  stops: TripStop[],
  route: MultiStopRouteOverlay | null
): void {
  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Deep Atmospheric Gradient Background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#020617');
  bg.addColorStop(0.55, '#0b1938');
  bg.addColorStop(1, '#0f2942');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative glow circles
  const glow1 = ctx.createRadialGradient(950, 140, 20, 950, 140, 340);
  glow1.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
  glow1.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(220, 560, 20, 220, 560, 320);
  glow2.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
  glow2.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);

  // Border frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  // 2. Header Brand & Trip Title
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 16px Inter, system-ui, sans-serif';
  ctx.fillText('TERRAVISTA · 3D TRAVEL POSTCARD', 68, 86);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 46px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
  ctx.fillText(tripName.slice(0, 34), 68, 145);

  const metaLine = route
    ? `${stops.length} Stops · ${formatDistance(route.totalDistanceKm)} · ~${formatDuration(route.totalDurationHours)} ${route.isRoadRoute ? 'drive' : 'flight'}`
    : `${stops.length} Curated ${stops.length === 1 ? 'Destination' : 'Destinations'}`;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillText(metaLine, 68, 185);

  // 3. Left Column: Numbered Stop List
  const maxShown = Math.min(stops.length, 6);
  let y = 248;
  for (let i = 0; i < maxShown; i++) {
    const stop = stops[i];

    // Number badge
    ctx.beginPath();
    ctx.arc(84, y - 6, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();

    ctx.fillStyle = '#020617';
    ctx.font = '800 15px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), 84, y - 1);
    ctx.textAlign = 'left';

    // Stop name
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText(stop.name.slice(0, 28), 116, y);

    if (stop.region) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '400 14px Inter, system-ui, sans-serif';
      ctx.fillText(stop.region.slice(0, 40), 116, y + 21);
    }

    if (i < maxShown - 1) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(84, y + 12);
      ctx.lineTo(84, y + 42);
      ctx.stroke();
    }
    y += 62;
  }

  // 4. Right Column: Stylized Geographic Route Map Graphic
  const boxX = 630;
  const boxY = 195;
  const boxW = 500;
  const boxH = 380;

  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  // Subtle lat/lng grid lines inside graphic box
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let gx = 1; gx < 5; gx++) {
    ctx.beginPath();
    ctx.moveTo(boxX + (boxW / 5) * gx, boxY);
    ctx.lineTo(boxX + (boxW / 5) * gx, boxY + boxH);
    ctx.stroke();
  }
  for (let gy = 1; gy < 4; gy++) {
    ctx.beginPath();
    ctx.moveTo(boxX, boxY + (boxH / 4) * gy);
    ctx.lineTo(boxX + boxW, boxY + (boxH / 4) * gy);
    ctx.stroke();
  }

  if (stops.length >= 1) {
    const lats = stops.map((s) => s.lat);
    const lngs = stops.map((s) => s.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = Math.max(0.05, maxLat - minLat);
    const lngSpan = Math.max(0.05, maxLng - minLng);

    const project = (lng: number, lat: number) => ({
      x: boxX + 55 + ((lng - minLng) / lngSpan) * (boxW - 110),
      y: boxY + boxH - 55 - ((lat - minLat) / latSpan) * (boxH - 110),
    });

    // Draw route polyline
    const pathPts =
      route && route.coords.length >= 2
        ? route.coords.map(([lng, lat]) => project(lng, lat))
        : stops.map((s) => project(s.lng, s.lat));

    if (pathPts.length >= 2) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pathPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      pathPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }

    // Draw stop nodes
    stops.forEach((s, i) => {
      const p = project(s.lng, s.lat);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#020617';
      ctx.font = '800 12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), p.x, p.y + 4);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      ctx.fillText(s.name.slice(0, 18), p.x + 15, p.y + 4);
    });
  }

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '500 13px Inter, system-ui, sans-serif';
  ctx.fillText(
    'Generated locally in browser · OpenStreetMap · Wikipedia · Wikivoyage',
    68,
    height - 52
  );

  // Trigger PNG download
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${tripName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-postcard.png`;
  a.click();
}
