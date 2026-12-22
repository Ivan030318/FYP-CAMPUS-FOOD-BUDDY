import type { MapViewport, Point } from './nearbyPlaces';

// Expo Go includes Google Maps on Android, but only Apple Maps on iOS.
// For installed builds, check the corresponding platform's native configuration.
export function supportsGoogleMap(
  platform: string, expoGo: boolean, configured?: { ios?: boolean; android?: boolean }
) {
  if (platform === 'ios') return !expoGo && configured?.ios === true;
  return platform === 'android' && (expoGo || configured?.android === true);
}

export function restaurantViewport(region: Point & { latitudeDelta: number; longitudeDelta: number }): MapViewport | null {
  const { latitude, longitude, latitudeDelta, longitudeDelta } = region;
  if (![latitude, longitude, latitudeDelta, longitudeDelta].every(Number.isFinite)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180
    || latitudeDelta <= 0 || longitudeDelta <= 0 || longitudeDelta > 360) return null;
  return {
    north: Math.min(90, latitude + latitudeDelta / 2),
    south: Math.max(-90, latitude - latitudeDelta / 2),
    // Keep the bounds continuous across the date line for viewportTiles.
    west: longitude - longitudeDelta / 2,
    east: longitude + longitudeDelta / 2,
  };
}
