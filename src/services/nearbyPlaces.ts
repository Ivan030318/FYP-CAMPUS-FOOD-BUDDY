import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

export type Point = { latitude: number; longitude: number };
export type NearbyPlace = Point & { id: string; name: string; distance: number };
export type MapViewport = { north: number; south: number; east: number; west: number };
type Tile = { x: number; y: number };
type TileCache = Record<string, { expires: number; places: NearbyPlace[] }>;
type TileStorage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };

export const SEARCH_RADIUS = 2000;
export const SPOT_SEARCH_RADIUS = 90;
const zoom = 14;
const dimension = 2 ** zoom;
const tileSource = process.env.EXPO_PUBLIC_OSM_VECTOR_TILE_BASE || 'https://vector.openstreetmap.org/shortbread_v1';
const appUserAgent = 'CampusFoodBuddy/1.0 (+https://github.com/Ivan030318/FYP-CAMPUS-FOOD-BUDDY)';
const cacheKey = `restaurant-tiles:${tileSource}`;
const standaloneCacheTime = 7 * 24 * 60 * 60 * 1000;

export function distanceInMeters(from: Point, to: Point): number {
  const radians = Math.PI / 180;
  const lat = (to.latitude - from.latitude) * radians;
  const lon = (to.longitude - from.longitude) * radians;
  const h = Math.sin(lat / 2) ** 2 + Math.cos(from.latitude * radians) * Math.cos(to.latitude * radians) * Math.sin(lon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function validPoint(point: Point | undefined): point is Point {
  return !!point && Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
}

export function restaurantTap(origin: Point, point: Point, google: boolean, venueName?: string) {
  if (!validPoint(origin) || !validPoint(point) || distanceInMeters(origin, point) > SEARCH_RADIUS) return null;
  const name = google && typeof venueName === 'string' ? venueName.trim().slice(0, 100) : '';
  const mode = google ? (name ? 'venue' : 'manual') : 'lookup';
  return { point: { latitude: point.latitude, longitude: point.longitude }, name, mode } as const;
}

export function makePinnedPlace(from: Point, pin: Point, name: string): NearbyPlace | null {
  if (!validPoint(from) || !validPoint(pin)) return null;
  const distance = distanceInMeters(from, pin);
  const label = name.trim().slice(0, 100);
  if (!label || !Number.isFinite(distance) || distance > SEARCH_RADIUS) return null;
  return { latitude: pin.latitude, longitude: pin.longitude, name: label, distance, id: `pin/${pin.latitude.toFixed(6)}/${pin.longitude.toFixed(6)}` };
}

function rankAround(point: Point, places: NearbyPlace[], radius: number): NearbyPlace[] {
  return places.map(place => ({ ...place, distance: distanceInMeters(point, place) }))
    .filter(place => place.distance <= radius).sort((a, b) => a.distance - b.distance);
}

export function restaurantsNearSpot(origin: Point, pin: Point, places: NearbyPlace[]): NearbyPlace[] {
  return rankAround(pin, places, SPOT_SEARCH_RADIUS)
    .filter(place => distanceInMeters(origin, place) <= SEARCH_RADIUS)
    .slice(0, 5);
}

function tileX(longitude: number) { return Math.floor((longitude + 180) / 360 * dimension); }
function tileY(latitude: number) {
  const radians = Math.max(-85.05, Math.min(85.05, latitude)) * Math.PI / 180;
  return Math.floor((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2 * dimension);
}

function around(point: Point, radius: number): MapViewport {
  const latitude = radius / 111000;
  const longitude = latitude / Math.max(0.08, Math.cos(point.latitude * Math.PI / 180));
  return { north: point.latitude + latitude, south: point.latitude - latitude, west: point.longitude - longitude, east: point.longitude + longitude };
}

export function viewportTiles(origin: Point, viewport?: MapViewport): Tile[] {
  const center = { x: tileX(origin.longitude), y: tileY(origin.latitude) };
  if (!viewport) return [{ ...center, x: (center.x + dimension) % dimension }];
  const nearby = around(origin, SEARCH_RADIUS);
  // Shift the displayed world copy closest to the user's starting point.
  const shift = 360 * Math.round((origin.longitude - (viewport.east + viewport.west) / 2) / 360);
  const west = Math.max(nearby.west, viewport.west + shift);
  const east = Math.min(nearby.east, viewport.east + shift);
  const south = Math.max(nearby.south, viewport.south);
  const north = Math.min(nearby.north, viewport.north);
  if (west > east || south > north) return [];
  const tiles: Tile[] = [];
  for (let x = tileX(west); x <= tileX(east); x++) {
    for (let y = tileY(north); y <= tileY(south); y++) tiles.push({ x, y });
  }
  const offset = (t: Tile) => (t.x - center.x) ** 2 + (t.y - center.y) ** 2;
  return tiles.sort((a, b) => offset(a) - offset(b)).slice(0, 9)
    .map(({ x, y }) => ({ x: (x + dimension) % dimension, y }));
}

export function readRestaurantTile(bytes: ArrayBuffer, { x, y }: Tile): NearbyPlace[] {
  const pois = new VectorTile(new PbfReader(new Uint8Array(bytes))).layers.pois;
  const places: NearbyPlace[] = [];
  for (let i = 0; pois && i < pois.length; i++) {
    const feature = pois.feature(i);
    const { amenity, name } = feature.properties;
    if (feature.type !== 1 || typeof name !== 'string' || !name.trim()
      || !['restaurant', 'cafe', 'fast_food', 'food_court'].some(kind => kind === amenity)) continue;
    const { geometry } = feature.toGeoJSON(x, y, zoom);
    if (geometry.type !== 'Point') continue;
    const [longitude, latitude] = geometry.coordinates;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    const label = name.trim().slice(0, 100);
    const lng = (longitude + 540) % 360 - 180;
    places.push({ id: `osm/${latitude.toFixed(5)}/${lng.toFixed(5)}/${label}`, name: label, latitude, longitude: lng, distance: 0 });
  }
  return places;
}

export function createRestaurantSearch(storage: TileStorage, native: boolean) {
  let cached: Promise<TileCache> | undefined;
  const ongoing = new Map<string, Promise<NearbyPlace[]>>();
  let writes = Promise.resolve();

  async function readTile(tile: Tile): Promise<NearbyPlace[]> {
    cached ??= storage.getItem(cacheKey).then(value => (value ? JSON.parse(value) || {} : {})).catch(() => ({}));
    const cache = await cached;
    const key = `${tile.x}/${tile.y}`;
    if (cache[key]?.expires > Date.now()) return cache[key].places;
    const alreadyLoading = ongoing.get(key);
    if (alreadyLoading) return alreadyLoading;

    const load = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6500);
      try {
        const response = await fetch(`${tileSource}/${zoom}/${key}.mvt`, {
          signal: controller.signal,
          ...(native ? { headers: { 'User-Agent': appUserAgent } } : { referrerPolicy: 'origin' as const }),
        });
        if (!response.ok) throw new Error('Restaurant data is unavailable.');
        const places = readRestaurantTile(await response.arrayBuffer(), tile);
        const cacheControl = response.headers.get('cache-control') || '';
        if (!/\bno-store\b/.test(cacheControl)) {
          const maxAge = cacheControl.match(/\bmax-age=(\d+)\b/)?.[1];
          const expires = response.headers.get('expires');
          const age = Number(response.headers.get('age')) || 0;
          const ttl = maxAge ? Math.max(0, Number(maxAge) - age) * 1000
            : expires ? Math.max(0, Date.parse(expires) - Date.now()) : standaloneCacheTime;
          cache[key] = { expires: Date.now() + ttl, places };
          for (const old of Object.keys(cache).slice(0, Math.max(0, Object.keys(cache).length - 32))) delete cache[old];
          writes = writes.then(() => storage.setItem(cacheKey, JSON.stringify(cache))).catch(() => {});
        }
        return places;
      } finally {
        clearTimeout(timeout);
        ongoing.delete(key);
      }
    })();
    ongoing.set(key, load);
    return load;
  }

  async function lookup(origin: Point, viewport: MapViewport | undefined, cancel: AbortSignal): Promise<NearbyPlace[]> {
    if (cancel.aborted) return [];
    const tiles = viewportTiles(origin, viewport);
    const responses = await Promise.allSettled(tiles.map(readTile));
    if (cancel.aborted) return [];
    const successful = responses.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    if (tiles.length && !successful.length) throw new Error('Restaurant search is unavailable.');
    return [...new Map(successful.flat().map(place => [place.id, place])).values()];
  }

  return {
    async nearby(origin: Point, cancel: AbortSignal, viewport?: MapViewport) {
      return rankAround(origin, await lookup(origin, viewport, cancel), SEARCH_RADIUS);
    },
    async atSpot(origin: Point, pin: Point, cancel: AbortSignal) {
      if (distanceInMeters(origin, pin) > SEARCH_RADIUS) return [];
      return restaurantsNearSpot(origin, pin, await lookup(origin, around(pin, SPOT_SEARCH_RADIUS), cancel));
    },
  };
}
