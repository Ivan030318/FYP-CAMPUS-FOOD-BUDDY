export type Point = { latitude: number; longitude: number };
export type NearbyPlace = Point & { id: string; name: string; distance: number };
type OsmElement = { id: number; type: string; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: { name?: string } };

export const SEARCH_RADIUS = 2000;
const endpoints = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const cache = new Map<string, { at: number; data: NearbyPlace[] }>();

export function distanceInMeters(from: Point, to: Point): number {
  const radians = Math.PI / 180;
  const lat = (to.latitude - from.latitude) * radians;
  const lon = (to.longitude - from.longitude) * radians;
  const h = Math.sin(lat / 2) ** 2 + Math.cos(from.latitude * radians) * Math.cos(to.latitude * radians) * Math.sin(lon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function makePinnedPlace(from: Point, pin: Point, name: string): NearbyPlace | null {
  const distance = distanceInMeters(from, pin);
  const label = name.trim().slice(0, 100);
  if (!label || !Number.isFinite(distance) || distance > SEARCH_RADIUS) return null;
  return { ...pin, name: label, distance, id: `pin/${pin.latitude.toFixed(6)}/${pin.longitude.toFixed(6)}` };
}

export async function fetchNearbyPlaces(position: Point, cancel: AbortSignal): Promise<NearbyPlace[]> {
  const area = `${position.latitude.toFixed(3)},${position.longitude.toFixed(3)}`;
  const localResults = (result: NearbyPlace[]) => result.map(place => ({ ...place, distance: distanceInMeters(position, place) }))
    .filter(place => place.distance <= SEARCH_RADIUS).sort((a, b) => a.distance - b.distance);
  const cached = cache.get(area);
  if (cached && Date.now() - cached.at < 120_000) return localResults(cached.data);
  // A slightly larger circle covers the rounding of the search area; filter by actual distance on-device.
  const query = `[out:json][timeout:5];nwr(around:2100,${area})[amenity~"^(restaurant|cafe|fast_food|food_court)$"][name];out center 100;`;
  for (const endpoint of endpoints) {
    if (cancel.aborted) return [];
    const controller = new AbortController();
    const abort = () => controller.abort();
    cancel.addEventListener('abort', abort);
    const timeout = setTimeout(abort, 6000);
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: `data=${encodeURIComponent(query)}`, signal: controller.signal });
      if (!response.ok) continue;
      const data = await response.json() as { elements?: OsmElement[]; remark?: string };
      if (!Array.isArray(data.elements) || data.remark) continue;
      const results = data.elements.flatMap((item): NearbyPlace[] => {
        const latitude = item.lat ?? item.center?.lat;
        const longitude = item.lon ?? item.center?.lon;
        const name = item.tags?.name?.trim();
        if (!name || typeof latitude !== 'number' || typeof longitude !== 'number' || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
        return [{ id: `${item.type}/${item.id}`, name, latitude, longitude, distance: 0 }];
      });
      if (cache.size >= 12) cache.delete(cache.keys().next().value!);
      cache.set(area, { at: Date.now(), data: results });
      return localResults(results);
    } catch {
      // The map and manual selection remain independent of this search.
    } finally {
      clearTimeout(timeout);
      cancel.removeEventListener('abort', abort);
    }
  }
  if (cancel.aborted) return [];
  throw new Error('Restaurant search is unavailable.');
}
