import { collection, doc, getDoc, deleteDoc, getDocFromServer, serverTimestamp, setDoc, getDocs, or, query, where, type Firestore } from 'firebase/firestore';
import type { PublicUserProfile } from '../types';
import type { DiscoveryArea, TimedArea } from './matchService';

export async function saveDiscoveryArea(db: Firestore, uid: string, area: DiscoveryArea | null) {
  const ref = doc(db, 'discoveryAreas', uid);
  if (!area) return deleteDoc(ref);
  return setDoc(ref, { ...area, updatedAt: serverTimestamp() });
}

export async function readDiscoveryArea(db: Firestore, uid: string): Promise<TimedArea | undefined> {
  // Don't revive a deleted or blocked area from a device cache.
  const row = await getDocFromServer(doc(db, 'discoveryAreas', uid));
  return parseDiscoveryArea(row.data());
}

export function parseDiscoveryArea(data: Record<string, any> | undefined): TimedArea | undefined {
  if (!data?.updatedAt?.toMillis) return;
  const updatedAt = data.updatedAt.toMillis();
  return 'campus' in data ? { campus: data.campus, updatedAt }
    : { latCell: data.latCell, lonCell: data.lonCell, updatedAt };
}

export async function readBuddyAreas(db: Firestore, ids: string[]) {
  const areas = new Map<string, TimedArea>();
  // Single-document reads let rules enforce blocks and expiry per candidate.
  for (let i = 0; i < ids.length; i += 12) {
    await Promise.all(ids.slice(i, i + 12).map(async id => {
      try {
        const area = await readDiscoveryArea(db, id);
        if (area) areas.set(id, area);
      } catch (error) {
        if ((error as { code?: string }).code !== 'permission-denied') throw error;
      }
    }));
  }
  return areas;
}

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

// Proximity and a common spot alone cannot qualify a buddy.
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
