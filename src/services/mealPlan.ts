export const MAX_MEAL_OPTIONS = 3;

export type Restaurant = { name: string; latitude: number; longitude: number };
type PlanStatus = 'pending' | 'confirmed' | 'declined';
export type MealPlan = {
  venueId: string;
  status: PlanStatus;
  proposedBy: string;
  options: Restaurant[];
  restaurant: Restaurant | null;
  legacy: boolean;
};

function readRestaurant(value: unknown): Restaurant | null {
  if (!value || typeof value !== 'object') return null;
  const { name, latitude, longitude } = value as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim() || name.length > 100
    || typeof latitude !== 'number' || !Number.isFinite(latitude) || Math.abs(latitude) > 90
    || typeof longitude !== 'number' || !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return { name, latitude, longitude };
}

export function restaurantKey({ name, latitude, longitude }: Restaurant): string {
  return `${latitude.toFixed(5)}/${longitude.toFixed(5)}/${name.trim().toLowerCase()}`;
}

export function restaurantOptions(places: readonly Restaurant[]): Restaurant[] {
  const options = new Map<string, Restaurant>();
  for (const place of places) {
    const option = readRestaurant({ ...place, name: place.name.trim().slice(0, 100) });
    if (option && !options.has(restaurantKey(option))) options.set(restaurantKey(option), option);
    if (options.size === MAX_MEAL_OPTIONS) break;
  }
  return [...options.values()];
}

export function readMealPlan(value: unknown): MealPlan | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  const { venueId, proposedBy, status } = data;
  if (typeof venueId !== 'string' || !venueId || typeof proposedBy !== 'string'
    || (status !== 'pending' && status !== 'confirmed' && status !== 'declined')) return null;
  const legacy = !('options' in data);
  const single = legacy ? readRestaurant(data) : null;
  const rawOptions = legacy ? [single] : data.options;
  if (!Array.isArray(rawOptions) || rawOptions.length < 1 || rawOptions.length > MAX_MEAL_OPTIONS) return null;
  const options = rawOptions.map(readRestaurant).filter((item): item is Restaurant => item !== null);
  if (options.length !== rawOptions.length) return null;
  const chosen = status === 'confirmed' ? (legacy ? single : readRestaurant(data.restaurant)) : null;
  const restaurant = chosen ? options.find(option => option.name === chosen.name
    && option.latitude === chosen.latitude && option.longitude === chosen.longitude) ?? null : null;
  return { venueId, proposedBy, status, options, restaurant, legacy };
}

export function mealDecision(plan: MealPlan, uid: string, index: number | null) {
  if (plan.status !== 'pending' || uid === plan.proposedBy) return null;
  if (index === null) return { status: 'declined' as const };
  const restaurant = plan.options[index];
  if (!restaurant) return null;
  return plan.legacy ? { status: 'confirmed' as const } : { status: 'confirmed' as const, restaurant };
}
