import L from 'leaflet';

export interface OsmPoiElement {
  id: string;
  lat: number;
  lng: number;
  name: string;
  categoryLabel: string;
  group: 'place' | 'food' | 'shop' | 'health' | 'public' | 'leisure';
  address?: string;
  priority: number;
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 40;
const MIN_POI_ZOOM = 16;

interface CachedArea {
  south: number;
  west: number;
  north: number;
  east: number;
  fetchedAt: number;
  items: OsmPoiElement[];
}

const areaCache: CachedArea[] = [];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function classifyOsmTags(tags: Record<string, string>): {
  categoryLabel: string;
  group: OsmPoiElement['group'];
  priority: number;
} {
  const place = tags.place;
  if (place) {
    const placeLabels: Record<string, string> = {
      neighbourhood: 'Permukiman / Kampung',
      quarter: 'Lingkungan / RW',
      suburb: 'Kelurahan / Kecamatan',
      village: 'Desa / Kelurahan',
      hamlet: 'Dusun / Kampung',
    };
    return {
      categoryLabel: placeLabels[place] || 'Wilayah Permukiman',
      group: 'place',
      priority: place === 'suburb' || place === 'village' ? 100 : 92,
    };
  }

  const shop = tags.shop;
  if (shop) {
    const shopLabels: Record<string, string> = {
      mobile_phone: 'Konter HP / Pulsa',
      telecommunication: 'Konter Seluler',
      electronics: 'Toko Elektronik / Konter',
      computer: 'Toko Komputer',
      convenience: 'Toko / Minimarket',
      supermarket: 'Supermarket',
      department_store: 'Toserba',
      general: 'Toko / Warung',
      kiosk: 'Kios / Warung',
      bakery: 'Toko Roti',
      clothes: 'Toko Pakaian',
      fashion: 'Toko Fashion',
      shoes: 'Toko Sepatu',
      cosmetics: 'Toko Kosmetik',
      hairdresser: 'Pangkas Rambut / Salon',
      beauty: 'Salon Kecantikan',
      motorcycle: 'Bengkel / Dealer Motor',
      motorcycle_repair: 'Bengkel Motor',
      car_repair: 'Bengkel Mobil',
      hardware: 'Toko Bangunan / Alat',
      stationery: 'Toko ATK',
      books: 'Toko Buku',
      laundry: 'Laundry',
      optician: 'Optik',
    };
    const isPriorityShop = shop === 'mobile_phone' || shop === 'convenience' || shop === 'supermarket';
    return {
      categoryLabel: shopLabels[shop] || `Toko (${shop.replace(/_/g, ' ')})`,
      group: 'shop',
      priority: isPriorityShop ? 84 : 74,
    };
  }

  const amenity = tags.amenity;
  if (amenity) {
    const nameLower = (tags.name || '').toLowerCase();
    const isWarteg = nameLower.includes('warteg') || nameLower.includes('warung');
    const amenityLabels: Record<string, { label: string; group: OsmPoiElement['group']; priority: number }> = {
      restaurant: { label: isWarteg ? 'Warteg / Rumah Makan' : 'Rumah Makan / Restoran', group: 'food', priority: 86 },
      fast_food: { label: isWarteg ? 'Warteg / Warung Makan' : 'Kedai / Makanan Cepat Saji', group: 'food', priority: 84 },
      cafe: { label: 'Kafe / Warung Kopi', group: 'food', priority: 82 },
      food_court: { label: 'Pujasera / Food Court', group: 'food', priority: 80 },
      ice_cream: { label: 'Kedai Es Krim', group: 'food', priority: 70 },
      pharmacy: { label: 'Apotek', group: 'health', priority: 85 },
      hospital: { label: 'Rumah Sakit', group: 'health', priority: 90 },
      clinic: { label: 'Klinik Kesehatan', group: 'health', priority: 83 },
      doctors: { label: 'Praktik Dokter', group: 'health', priority: 78 },
      dentist: { label: 'Dokter Gigi', group: 'health', priority: 75 },
      place_of_worship: { label: tags.religion === 'muslim' ? 'Masjid / Musholla' : 'Tempat Ibadah', group: 'public', priority: 81 },
      school: { label: 'Sekolah', group: 'public', priority: 82 },
      university: { label: 'Kampus / Universitas', group: 'public', priority: 86 },
      college: { label: 'Perguruan Tinggi', group: 'public', priority: 80 },
      kindergarten: { label: 'TK / PAUD', group: 'public', priority: 72 },
      fuel: { label: 'SPBU / Pom Bensin', group: 'public', priority: 86 },
      bank: { label: 'Bank', group: 'public', priority: 79 },
      atm: { label: 'ATM', group: 'public', priority: 72 },
      police: { label: 'Kantor Polisi', group: 'public', priority: 83 },
      post_office: { label: 'Kantor Pos', group: 'public', priority: 77 },
      marketplace: { label: 'Pasar Tradisional', group: 'shop', priority: 87 },
      parking: { label: 'Area Parkir', group: 'public', priority: 60 },
      community_centre: { label: 'Balai Warga / RW', group: 'public', priority: 73 },
      townhall: { label: 'Kantor Kelurahan / Kecamatan', group: 'public', priority: 84 },
    };
    const matched = amenityLabels[amenity];
    if (matched) {
      return {
        categoryLabel: matched.label,
        group: matched.group,
        priority: matched.priority,
      };
    }
    return {
      categoryLabel: `Fasilitas (${amenity.replace(/_/g, ' ')})`,
      group: 'public',
      priority: 66,
    };
  }

  if (tags.healthcare) {
    return {
      categoryLabel: `Kesehatan (${tags.healthcare.replace(/_/g, ' ')})`,
      group: 'health',
      priority: 79,
    };
  }

  if (tags.tourism) {
    const tourismLabels: Record<string, string> = {
      hotel: 'Hotel',
      guest_house: 'Penginapan / Homestay',
      hostel: 'Hostel',
      motel: 'Penginapan',
      attraction: 'Tempat Wisata',
      museum: 'Museum',
      viewpoint: 'Titik Panorama',
    };
    return {
      categoryLabel: tourismLabels[tags.tourism] || `Wisata (${tags.tourism.replace(/_/g, ' ')})`,
      group: 'leisure',
      priority: 76,
    };
  }

  if (tags.leisure) {
    const leisureLabels: Record<string, string> = {
      park: 'Taman Kota',
      playground: 'Taman Bermain',
      sports_centre: 'Gelanggang Olahraga',
      pitch: 'Lapangan Olahraga',
      fitness_centre: 'Pusat Kebugaran / Gym',
      swimming_pool: 'Kolam Renang',
    };
    return {
      categoryLabel: leisureLabels[tags.leisure] || `Rekreasi (${tags.leisure.replace(/_/g, ' ')})`,
      group: 'leisure',
      priority: 71,
    };
  }

  if (tags.craft) {
    return {
      categoryLabel: `Jasa / Usaha (${tags.craft.replace(/_/g, ' ')})`,
      group: 'shop',
      priority: 68,
    };
  }

  if (tags.office) {
    return {
      categoryLabel: `Kantor (${tags.office.replace(/_/g, ' ')})`,
      group: 'public',
      priority: 69,
    };
  }

  return { categoryLabel: 'Lokasi OpenStreetMap', group: 'public', priority: 50 };
}

function getGroupColor(group: OsmPoiElement['group']): string {
  switch (group) {
    case 'food':
      return '#EA580C';
    case 'shop':
      return '#2563EB';
    case 'health':
      return '#DC2626';
    case 'public':
      return '#0D9488';
    case 'leisure':
      return '#16A34A';
    case 'place':
    default:
      return '#475569';
  }
}

function formatOsmAddress(tags: Record<string, string>): string | undefined {
  const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ').trim();
  const sub = tags['addr:suburb'] || tags['addr:village'] || tags['addr:city'] || '';
  const combined = [street, sub].filter(Boolean).join(', ').trim();
  return combined || undefined;
}

function parseOverpassJson(data: unknown): OsmPoiElement[] {
  const elements = (data as { elements?: unknown[] })?.elements;
  if (!Array.isArray(elements)) return [];

  const seenNamesAtCoord = new Set<string>();
  const out: OsmPoiElement[] = [];

  for (const raw of elements) {
    if (!raw || typeof raw !== 'object') continue;
    const el = raw as {
      type?: string;
      id?: number;
      lat?: number;
      lon?: number;
      center?: { lat?: number; lon?: number };
      tags?: Record<string, string>;
    };
    const tags = el.tags;
    const name = tags?.name?.trim();
    if (!tags || !name) continue;

    const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const lng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const dedupeKey = `${name.toLowerCase()}|${lat.toFixed(4)},${lng.toFixed(4)}`;
    if (seenNamesAtCoord.has(dedupeKey)) continue;
    seenNamesAtCoord.add(dedupeKey);

    const { categoryLabel, group, priority } = classifyOsmTags(tags);
    out.push({
      id: `${el.type || 'n'}-${el.id || dedupeKey}`,
      lat,
      lng,
      name,
      categoryLabel,
      group,
      address: formatOsmAddress(tags),
      priority,
    });
  }

  out.sort((a, b) => b.priority - a.priority);
  return out;
}

function findCoveredCache(
  south: number,
  west: number,
  north: number,
  east: number
): OsmPoiElement[] | null {
  const now = Date.now();
  for (let i = areaCache.length - 1; i >= 0; i--) {
    const c = areaCache[i];
    if (now - c.fetchedAt > CACHE_TTL_MS) {
      areaCache.splice(i, 1);
      continue;
    }
    if (south >= c.south && west >= c.west && north <= c.north && east <= c.east) {
      return c.items;
    }
  }
  return null;
}

function storeCache(entry: CachedArea) {
  areaCache.push(entry);
  if (areaCache.length > MAX_CACHE_ENTRIES) {
    areaCache.shift();
  }
}

async function fetchOverpassArea(
  south: number,
  west: number,
  north: number,
  east: number,
  signal: AbortSignal
): Promise<OsmPoiElement[]> {
  // Clamp bounding box to keep Overpass queries fast & lightweight (~2.5 km max span)
  const centerLat = (south + north) / 2;
  const centerLng = (west + east) / 2;
  const halfLat = Math.min(0.012, Math.max(0.0025, (north - south) / 2 + 0.0015));
  const halfLng = Math.min(0.014, Math.max(0.0025, (east - west) / 2 + 0.0015));

  const s = Number((centerLat - halfLat).toFixed(5));
  const w = Number((centerLng - halfLng).toFixed(5));
  const n = Number((centerLat + halfLat).toFixed(5));
  const e = Number((centerLng + halfLng).toFixed(5));

  const cached = findCoveredCache(south, west, north, east);
  if (cached) return cached;

  const bbox = `${s},${w},${n},${e}`;
  const query = `[out:json][timeout:9];(nwr["name"]["amenity"](${bbox});nwr["name"]["shop"](${bbox});nwr["name"]["healthcare"](${bbox});nwr["name"]["tourism"](${bbox});nwr["name"]["leisure"](${bbox});nwr["name"]["office"](${bbox});nwr["name"]["craft"](${bbox});nwr["name"]["place"~"^(neighbourhood|suburb|village|hamlet|quarter)$"](${bbox}););out center 180;`;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    if (signal.aborted) return [];
    const reqController = new AbortController();
    const onParentAbort = () => reqController.abort();
    signal.addEventListener('abort', onParentAbort, { once: true });
    const timer = window.setTimeout(() => reqController.abort(), 6500);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`,
        signal: reqController.signal,
      });
      if (!res.ok) continue;
      const json = await res.json();
      const items = parseOverpassJson(json);
      storeCache({
        south: s,
        west: w,
        north: n,
        east: e,
        fetchedAt: Date.now(),
        items,
      });
      return items;
    } catch {
      if (signal.aborted) return [];
    } finally {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', onParentAbort);
    }
  }

  return [];
}

export interface OsmPoiOverlayController {
  cleanup: () => void;
  refresh: () => void;
}

/**
 * Attach live, free OpenStreetMap POI & settlement labels via Overpass API
 * at close zoom (>= 16). Uses viewport bounding-box caching, debouncing,
 * screen-space collision avoidance, and silent fallback on network errors.
 * Never fabricates any POI that does not exist in OpenStreetMap.
 */
export function attachOsmPoiOverlay(map: L.Map): OsmPoiOverlayController {
  let disposed = false;
  let debounceTimer: number | null = null;
  let activeAbort: AbortController | null = null;

  const paneName = 'kamoj-osm-poi-pane';
  if (!map.getPane(paneName)) {
    const pane = map.createPane(paneName);
    pane.style.zIndex = '435'; // Above tiles/routes (400), safely below main pins (600) & popups (700)
  }

  const layerGroup = L.layerGroup().addTo(map);

  const renderPois = (items: OsmPoiElement[]) => {
    if (disposed) return;
    layerGroup.clearLayers();

    const zoom = map.getZoom();
    if (zoom < MIN_POI_ZOOM) return;

    const bounds = map.getBounds();
    const maxLabels = zoom >= 18 ? 115 : zoom >= 17 ? 80 : 50;
    const minDx = zoom >= 18 ? 58 : 74;
    const minDy = zoom >= 18 ? 20 : 24;
    const placedPoints: Array<{ x: number; y: number }> = [];

    let count = 0;
    for (const poi of items) {
      if (count >= maxLabels) break;
      if (!bounds.contains([poi.lat, poi.lng])) continue;

      const pt = map.latLngToLayerPoint([poi.lat, poi.lng]);
      const collides = placedPoints.some(
        (p) => Math.abs(p.x - pt.x) < minDx && Math.abs(p.y - pt.y) < minDy
      );
      if (collides) continue;

      placedPoints.push({ x: pt.x, y: pt.y });
      count += 1;

      const safeName = escapeHtml(poi.name);
      const safeCat = escapeHtml(poi.categoryLabel);
      const safeAddr = poi.address ? escapeHtml(poi.address) : '';
      const dotColor = getGroupColor(poi.group);

      const icon =
        poi.group === 'place'
          ? L.divIcon({
              className: 'kamoj-osm-place-label',
              iconSize: [140, 20],
              iconAnchor: [70, 10],
              html: `<div style="display:flex;justify-content:center;align-items:center;pointer-events:auto;cursor:pointer;">
                <span style="font-size:10px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;color:#334155;text-shadow:0 0 3px #FFFFFF,0 0 3px #FFFFFF,0 0 2px #FFFFFF;white-space:nowrap;max-width:136px;overflow:hidden;text-overflow:ellipsis;">${safeName}</span>
              </div>`,
            })
          : L.divIcon({
              className: 'kamoj-osm-poi-label',
              iconSize: [150, 20],
              iconAnchor: [8, 10],
              html: `<div style="display:inline-flex;align-items:center;gap:4px;pointer-events:auto;cursor:pointer;max-width:146px;">
                <span style="width:8px;height:8px;border-radius:999px;background:${dotColor};border:1.5px solid #FFFFFF;box-shadow:0 1px 3px rgba(15,23,42,0.45);flex-shrink:0;"></span>
                <span style="font-size:10.5px;font-weight:700;line-height:1.15;color:#111827;text-shadow:0 0 3px #FFFFFF,0 0 3px #FFFFFF,0 0 2px #FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${safeName}</span>
              </div>`,
            });

      const marker = L.marker([poi.lat, poi.lng], {
        icon,
        pane: paneName,
        keyboard: false,
      });

      marker.bindPopup(
        `<div style="min-width:165px;max-width:230px;font-family:system-ui,-apple-system,sans-serif;">
          <div style="font-size:13px;font-weight:800;color:#0F172A;line-height:1.25;">${safeName}</div>
          <div style="margin-top:3px;display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;color:${dotColor};">
            <span style="width:7px;height:7px;border-radius:999px;background:${dotColor};display:inline-block;"></span>
            <span>${safeCat}</span>
          </div>
          ${safeAddr ? `<div style="margin-top:4px;font-size:11px;color:#475569;line-height:1.3;">${safeAddr}</div>` : ''}
          <div style="margin-top:5px;font-size:10px;color:#64748B;">Sumber: Data OpenStreetMap</div>
        </div>`,
        { closeButton: false, offset: [0, -6] }
      );

      marker.addTo(layerGroup);
    }
  };

  const loadForViewport = () => {
    if (disposed) return;
    if (map.getZoom() < MIN_POI_ZOOM) {
      activeAbort?.abort();
      activeAbort = null;
      layerGroup.clearLayers();
      return;
    }

    const b = map.getBounds();
    const s = b.getSouth();
    const w = b.getWest();
    const n = b.getNorth();
    const e = b.getEast();

    const cached = findCoveredCache(s, w, n, e);
    if (cached) {
      renderPois(cached);
      return;
    }

    activeAbort?.abort();
    const controller = new AbortController();
    activeAbort = controller;

    fetchOverpassArea(s, w, n, e, controller.signal)
      .then((items) => {
        if (!disposed && !controller.signal.aborted && items.length > 0) {
          renderPois(items);
        }
      })
      .catch(() => {
        // Silent fallback: never disturb tiles, pins, routes, or GPS if Overpass is slow/offline
      });
  };

  const scheduleLoad = () => {
    if (disposed) return;
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    if (map.getZoom() < MIN_POI_ZOOM) {
      layerGroup.clearLayers();
      return;
    }
    debounceTimer = window.setTimeout(loadForViewport, 420);
  };

  map.on('moveend', scheduleLoad);
  map.on('zoomend', scheduleLoad);
  map.whenReady(() => {
    scheduleLoad();
  });

  return {
    cleanup: () => {
      disposed = true;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      activeAbort?.abort();
      activeAbort = null;
      map.off('moveend', scheduleLoad);
      map.off('zoomend', scheduleLoad);
      layerGroup.clearLayers();
      layerGroup.remove();
    },
    refresh: () => {
      loadForViewport();
    },
  };
}
