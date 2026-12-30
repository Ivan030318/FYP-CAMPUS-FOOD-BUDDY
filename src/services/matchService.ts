import type { FoodBuddyRequest, PublicUserProfile, UserProfile } from '../types';

export interface MatchCandidate {
  areaLabel: string;
  distanceKm: number;
  previousChatId?: string;
  profile: PublicUserProfile;
  /** Explainable 0–100 compatibility score. */
  score: number;
  sharedFoodPreferences: string[];
  sharedMealTimes: string[];
  sameDiningLocation: boolean;
}

export function hasDiningPreferences(profile: PublicUserProfile | null): boolean {
  return !!profile && profile.food_preferences.length > 0 && profile.available_meal_times.length > 0;
}

// "No preference" completes a profile but is never a shared food choice.
export function specificFoods(profile: PublicUserProfile): string[] {
  return profile.food_preferences.filter(food => food !== 'No Specific Preference');
}

export const radii = [1, 3, 5, 10] as const;
export type Radius = typeof radii[number];
// Read previously saved choices only. New selections use approximate coordinates.
const legacyCenters = {
  cyberjaya: { latitude: 2.926, longitude: 101.642 },
  melaka: { latitude: 2.249, longitude: 102.277 },
};
type Campus = keyof typeof legacyCenters;
export type DiscoveryArea = { campus: Campus } | { latCell: number; lonCell: number };
export type TimedArea = DiscoveryArea & { updatedAt: number };
export const areaLifetime = 86_400_000;

// Round on device. Never send a device position to Firestore.
export function approximateArea(latitude: number, longitude: number): DiscoveryArea {
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) throw new Error('Invalid position');
  return { latCell: Math.round(latitude * 200), lonCell: Math.round(longitude * 200) };
}

export function isCurrentArea(area: TimedArea | undefined, now = Date.now()): area is TimedArea {
  if (!area) return false;
  if ('campus' in area) return Object.prototype.hasOwnProperty.call(legacyCenters, area.campus);
  return Number.isInteger(area.latCell) && Math.abs(area.latCell) <= 18000
    && Number.isInteger(area.lonCell) && Math.abs(area.lonCell) <= 36000
    && area.updatedAt + areaLifetime > now;
}

export function areaCenter(area: DiscoveryArea) {
  return 'campus' in area ? legacyCenters[area.campus] :
    { latitude: area.latCell / 200, longitude: area.lonCell / 200 };
}

export function distanceKm(from: DiscoveryArea, to: DiscoveryArea) {
  const a = areaCenter(from), b = areaCenter(to);
  const rad = Math.PI / 180;
  const h = Math.sin((a.latitude - b.latitude) * rad / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad)
    * Math.sin((a.longitude - b.longitude) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function scoreMatch(current: UserProfile, candidate: PublicUserProfile, km: number) {
  const foods = specificFoods(current);
  const sharedFoodPreferences = candidate.food_preferences.filter(food => foods.includes(food));
  const sharedMealTimes = candidate.available_meal_times.filter((t) =>
    current.available_meal_times.includes(t)
  );
  const currentSpot = current.dining_location.trim().toLowerCase();
  const candidateSpot = candidate.dining_location.trim().toLowerCase();
  const compareLocation = Boolean(currentSpot && candidateSpot);
  const sameDiningLocation = compareLocation && currentSpot === candidateSpot;

  const mealTimeScore = current.available_meal_times.length
    ? (sharedMealTimes.length / current.available_meal_times.length) * 40
    : 0;
  const foodPreferenceScore = foods.length
    ? (sharedFoodPreferences.length / foods.length) * 30
    : 0;
  const proximityScore = Math.max(0, 20 - 2 * km);
  const possibleScore = compareLocation ? 100 : 90;
  const total = mealTimeScore + foodPreferenceScore + proximityScore + (sameDiningLocation ? 10 : 0);
  const score = Math.round(Math.min(100, total / possibleScore * 100));
  return { profile: candidate, score, sharedFoodPreferences, sharedMealTimes, sameDiningLocation };
}

const DAY = 86_400_000;

export function canRetryInvite(request: FoodBuddyRequest, now = Date.now()) {
  return request.status === 'rejected' && typeof request.responded_at === 'number'
    && request.responded_at > 0 && now - request.responded_at >= 7 * DAY;
}

export function canRediscoverMeal(completedAt?: number, now = Date.now(), requestedAt = 0) {
  return typeof completedAt === 'number' && completedAt > 0 && completedAt <= now
    && (now - completedAt >= DAY || requestedAt > completedAt);
}

export function requestedBuddyIds(uid: string, requests: FoodBuddyRequest[]): string[] {
  return requests.filter(request => !canRetryInvite(request)).map(request =>
    request.requester_id === uid ? request.recipient_id : request.requester_id
  );
}

export function buildMatchList(
  current: UserProfile,
  others: PublicUserProfile[],
  areas: ReadonlyMap<string, TimedArea>,
  radius: Radius,
  excludedUserIds: string[] = [],
  now = Date.now(),
): MatchCandidate[] {
  const origin = areas.get(current.user_id);
  if (!isCurrentArea(origin, now)) return [];
  const excluded = new Set([current.user_id, ...current.blocked_users, ...excludedUserIds]);
  const results: MatchCandidate[] = [];
  for (const user of others) {
    if (excluded.has(user.user_id)) continue;
    const area = areas.get(user.user_id);
    if (!isCurrentArea(area, now)) continue;
    const km = distanceKm(origin, area);
    if (!(km <= radius)) continue;
    const match = scoreMatch(current, user, km);
    if (match.score < 25 || !(match.sharedMealTimes.length || match.sharedFoodPreferences.length)) continue;
    const areaLabel = km < 1 ? 'Under 1 km away' : `≈ ${km.toFixed(1)} km away`;
    results.push({ ...match, distanceKm: km, areaLabel });
  }
  return results.sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);
}
