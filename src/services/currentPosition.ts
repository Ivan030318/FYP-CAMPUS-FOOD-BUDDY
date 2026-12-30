import * as Location from 'expo-location';
import type { Point } from './nearbyPlaces';

export async function getPosition(maxErrorMeters?: number): Promise<Point> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Allow location access to see what’s nearby.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const location = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Could not get your location in time. Check that location services are on, then try again.')), 12_000); }),
    ]);
    if (maxErrorMeters && (location.coords.accuracy == null || location.coords.accuracy > maxErrorMeters)) {
      throw new Error('Location is too imprecise. Try again with precise location enabled.');
    }
    return { latitude: location.coords.latitude, longitude: location.coords.longitude };
  } finally { if (timer) clearTimeout(timer); }
}
