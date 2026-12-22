import { collection, doc, getDoc, getDocs, or, query, where, type Firestore } from 'firebase/firestore';
import type { PublicUserProfile } from '../types';

// Older meals must not override an active plan.
export async function latestMealCompletion(db: Firestore, chatId: string): Promise<number | undefined> {
  try {
    const plan = (await getDoc(doc(db, 'chats', chatId, 'meeting', 'current'))).data();
    if (!plan || plan.status !== 'confirmed' || typeof plan.venueId !== 'string' || !plan.venueId) return;
    const meal = (await getDoc(doc(db, 'mealResults', plan.venueId))).data();
    if (meal?.chat_id === chatId) return meal.completed_at?.toMillis();
  } catch (error) {
    // Blocked chats are intentionally unreadable.
    if ((error as { code?: string }).code !== 'permission-denied') throw error;
  }
}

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
