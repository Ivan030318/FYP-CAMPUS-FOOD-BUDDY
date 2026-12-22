import type { MapViewport, Point } from '../services/nearbyPlaces';

export type MapPlace = Point & { id: string; name: string; selected?: boolean };
export type MapState = 'ready' | 'unavailable';
export const NEARBY_MAP_HEIGHT = 335;
export type NearbyMapProps = Point & {
  places: MapPlace[];
  onPin: (point: Point, venueName?: string) => void;
  preview?: Point | null;
  onState: (state: MapState) => void;
  onViewport: (viewport: MapViewport) => void;
};

export const webKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY?.trim() ?? '';
export const webPlaceDetails = process.env.EXPO_PUBLIC_GOOGLE_MAPS_PLACE_DETAILS === 'true';

// Only the browser-restricted Maps JS key may be sent to the Google Maps page.
// Exclude app/user details, other Firebase fields and both native SDK keys.
export function browserMapMessage({ latitude, longitude, places, preview }: NearbyMapProps): string {
  return JSON.stringify({
    type: 'restaurant-map', key: webKey, placeDetails: webPlaceDetails, latitude, longitude,
    places: places.map(({ id, name, latitude, longitude, selected }) => ({ id, name, latitude, longitude, selected })),
    preview: preview && { latitude: preview.latitude, longitude: preview.longitude },
  });
}

export function handleMapMessage(message: string, props: NearbyMapProps): void {
  if (message.length > 4096) return;
  let data;
  try { data = JSON.parse(message); } catch { return; }
  if (!data || typeof data !== 'object') return;
  if (data.type === 'nearby-place' && typeof data.id === 'string') {
    const place = props.places.find(place => place.id === data.id);
    if (place) props.onPin({ latitude: place.latitude, longitude: place.longitude }, place.name);
  } else if (data.type === 'nearby-pin' && Number.isFinite(data.latitude) && Number.isFinite(data.longitude)
      && Math.abs(data.latitude) <= 90 && Math.abs(data.longitude) <= 180) {
    const name = typeof data.name === 'string' ? data.name.trim().slice(0, 100) : undefined;
    props.onPin({ latitude: data.latitude, longitude: data.longitude }, name);
  } else if (data.type === 'nearby-map' && (data.state === 'ready' || data.state === 'unavailable')) {
    props.onState(data.state);
  } else if (data.type === 'nearby-viewport') {
    const { north, south, east, west } = data;
    if ([north, south, east, west].every(Number.isFinite) && south >= -90 && north <= 90
      && south <= north && west <= east && east - west <= 360 && Math.abs(east) <= 540 && Math.abs(west) <= 540) {
      props.onViewport({ north, south, east, west });
    }
  }
}
