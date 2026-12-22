import { collection, getDocs, or, query, where, type Firestore } from 'firebase/firestore';
import type { PublicUserProfile } from '../types';

// Same location alone is worth 20, below the 25-point cutoff. Fetch everyone
// with a possible meal OR food overlap before computing the full ranking.
export async function getDiscoverDirectory(
  db: Firestore, uid: string, meals: readonly string[], foods: readonly string[]
): Promise<PublicUserProfile[]> {
  if (!meals.length) return [];
  const mealMatch = where('available_meal_times', 'array-contains-any', [...new Set(meals)]);
  const users = collection(db, 'users');
  const ref = foods.length
    ? query(users, or(mealMatch, where('food_preferences', 'array-contains-any', [...new Set(foods)])))
    : query(users, mealMatch);
  const result = await getDocs(ref);
  return result.docs.filter(row => row.id !== uid).map(row => row.data() as PublicUserProfile);
}
