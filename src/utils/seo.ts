const DEFAULT_TITLE =
  'TerraVista — Interactive 3D World Travel Explorer & Offline Trip Planner';
const DEFAULT_DESCRIPTION =
  'Explore any city or region on Earth in living 3D terrain. Discover real destination photos, why places are famous, top activities, live weather, road routes, and plan private multi-stop trips locally in your browser — 100% free with zero login.';

function setMetaTag(name: string, content: string, isProperty = false): void {
  const attr = isProperty ? 'property' : 'name';
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function updatePageSeo(opts?: {
  placeName?: string;
  displayName?: string;
  summary?: string;
}): void {
  if (!opts?.placeName) {
    document.title = DEFAULT_TITLE;
    setMetaTag('description', DEFAULT_DESCRIPTION);
    setMetaTag('og:title', DEFAULT_TITLE, true);
    setMetaTag('og:description', DEFAULT_DESCRIPTION, true);
    return;
  }

  const title = `${opts.placeName} 3D Map, Top Spots & Travel Guide — TerraVista`;
  const desc = opts.summary
    ? `${opts.summary.slice(0, 155)}…`
    : `Explore ${opts.displayName || opts.placeName} in 3D terrain with real photos, top attractions, activities, live weather, and route planning on TerraVista.`;

  document.title = title;
  setMetaTag('description', desc);
  setMetaTag('og:title', title, true);
  setMetaTag('og:description', desc, true);
}
