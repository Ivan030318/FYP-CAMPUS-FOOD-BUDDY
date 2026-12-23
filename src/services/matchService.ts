import type { FoodBuddyRequest, PublicUserProfile, UserProfile } from '../types';

export interface MatchCandidate {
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

/**
 * Explainable rule-based matching. Meal time is weighted most heavily because it is the
 * hardest constraint for arranging a shared meal; food preference and location follow.
 */
export function scoreMatch(current: UserProfile, candidate: PublicUserProfile): MatchCandidate {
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
    ? (sharedMealTimes.length / current.available_meal_times.length) * 50
    : 0;
  const foodPreferenceScore = foods.length
    ? (sharedFoodPreferences.length / foods.length) * 30
    : 0;
  const locationScore = sameDiningLocation ? 20 : 0;
  const possibleScore = compareLocation ? 100 : 80;
  const score = Math.round(Math.min(100, (mealTimeScore + foodPreferenceScore + locationScore) / possibleScore * 100));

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
  excludedUserIds: string[] = []
): MatchCandidate[] {
  const excluded = new Set([current.user_id, ...current.blocked_users, ...excludedUserIds]);
  return others
    .filter(user => !excluded.has(user.user_id))
    .map((u) => scoreMatch(current, u))
    .filter((candidate) => candidate.score >= 25)
    .sort((a, b) => b.score - a.score);
}
