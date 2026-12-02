export const ARRIVAL_RADIUS_METERS = 150;
export const ARRIVAL_REFRESH_MS = 15_000;
export const ARRIVAL_FRESH_MS = 45_000;
export const MAX_CLOCK_AHEAD_MS = 10_000;

export type ArrivalStatus = 'nearby' | 'away' | 'uncertain';
type Point = { latitude: number; longitude: number };

export function classifyArrival(venue: Point, location: Point & { accuracy: number | null }): ArrivalStatus {
  const radians = Math.PI / 180;
  const latitude = (location.latitude - venue.latitude) * radians;
  const longitude = (location.longitude - venue.longitude) * radians;
  const a = Math.sin(latitude / 2) ** 2 + Math.cos(venue.latitude * radians)
    * Math.cos(location.latitude * radians) * Math.sin(longitude / 2) ** 2;
  const distance = 12_742_000 * Math.asin(Math.min(1, Math.sqrt(a)));
  const { accuracy } = location;
  if (!Number.isFinite(distance) || accuracy == null || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100) return 'uncertain';
  if (distance + accuracy <= ARRIVAL_RADIUS_METERS) return 'nearby';
  if (distance - accuracy > ARRIVAL_RADIUS_METERS) return 'away';
  return 'uncertain';
}

export function getBuddyArrival(
  venueId: string,
  arrival: { venueId: string; status: ArrivalStatus; observedAt: number; updatedAt: number } | null,
  connected: boolean,
  now: number,
): ArrivalStatus | 'unavailable' | 'not_sharing' {
  if (!connected) return 'unavailable';
  if (!arrival || arrival.venueId !== venueId) return 'not_sharing';
  const age = now - Math.min(arrival.observedAt, arrival.updatedAt);
  return age >= -MAX_CLOCK_AHEAD_MS && age < ARRIVAL_FRESH_MS ? arrival.status : 'unavailable';
}
