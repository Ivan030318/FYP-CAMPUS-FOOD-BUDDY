import { collection, doc, increment, onSnapshot, query, runTransaction, serverTimestamp, where, type Firestore, type Timestamp, type Transaction } from 'firebase/firestore';

export type DiningStats = { meals: number; ratings: number; stars: number };
export type MealResult = {
  id: string;
  chat_id: string;
  participants: [string, string];
  restaurant: string;
  finished_by: string[];
  completed_at: Timestamp | null;
  scores: Record<string, number>;
};

const summaryRef = (db: Firestore, uid: string) => doc(db, 'diningStats', uid);
const resultRef = (db: Firestore, id: string) => doc(db, 'mealResults', id);

export function watchDiningStats(db: Firestore, uid: string, onValue: (stats: DiningStats | null) => void) {
  return onSnapshot(summaryRef(db, uid), { includeMetadataChanges: true }, snap => {
    if (!snap.exists() && snap.metadata.fromCache) return;
    onValue(snap.exists() ? snap.data() as DiningStats : { meals: 0, ratings: 0, stars: 0 });
  }, () => onValue(null));
}

export function watchMealResult(db: Firestore, id: string, onValue: (meal: MealResult | null) => void, onError: () => void) {
  return onSnapshot(resultRef(db, id), snap => onValue(snap.exists() ? { ...(snap.data() as Omit<MealResult, 'id'>), id } : null), onError);
}

export function watchDiningHistory(db: Firestore, uid: string, onValue: (meals: MealResult[]) => void, onError: () => void) {
  return onSnapshot(query(collection(db, 'mealResults'), where('participants', 'array-contains', uid)), snap => {
    const meals = snap.docs.map(row => ({ ...(row.data() as Omit<MealResult, 'id'>), id: row.id }));
    onValue(meals.filter(row => row.completed_at).sort((a, b) => (b.completed_at?.toMillis() ?? 0) - (a.completed_at?.toMillis() ?? 0)));
  }, onError);
}

function incrementStats(db: Firestore, tx: Transaction, uid: string, meal: string, meals: number, ratings: number, stars: number) {
  tx.set(summaryRef(db, uid), { meals: increment(meals), ratings: increment(ratings), stars: increment(stars), last_meal: meal }, { merge: true });
}

export const WAIT_FOR_MEAL = 'Both buddies need to finish this meal before planning another.';

// Re-read the result in the plan transaction. The other buddy can finish while
// the restaurant picker is still open, even if the original screen was current.
export async function checkMealReplacement(db: Firestore, tx: Transaction, id: string) {
  const result = await tx.get(resultRef(db, id));
  if (result.exists() && !result.data().completed_at) throw new Error(WAIT_FOR_MEAL);
}

export function confirmMealFinished(db: Firestore, chatId: string, id: string, uid: string) {
  return runTransaction(db, async tx => {
    const ref = resultRef(db, id);
    const current = (await tx.get(ref)).data() as Omit<MealResult, 'id'> | undefined;
    const plan = (await tx.get(doc(db, 'chats', chatId, 'meeting', 'current'))).data();
    if (plan?.venueId !== id || plan.status !== 'confirmed') throw new Error('This restaurant is no longer confirmed.');
    if (current && current.chat_id !== chatId) throw new Error('This meal could not be found.');
    if (current?.finished_by.includes(uid)) return;
    if (!current) {
      const chat = (await tx.get(doc(db, 'chats', chatId))).data();
      const restaurant = plan.restaurant?.name ?? plan.name;
      if (!chat?.user_ids?.includes(uid) || typeof restaurant !== 'string') throw new Error('This meal could not be found.');
      tx.set(ref, { chat_id: chatId, participants: chat.user_ids, restaurant, finished_by: [uid], completed_at: null, scores: {} });
    } else {
      tx.update(ref, { finished_by: [...current.finished_by, uid], completed_at: serverTimestamp() });
      for (const member of current.participants) incrementStats(db, tx, member, id, 1, 0, 0);
    }
  });
}

export function rateMealBuddy(db: Firestore, id: string, uid: string, stars: number) {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return Promise.reject(new Error('Select one to five stars.'));
  return runTransaction(db, async tx => {
    const ref = resultRef(db, id);
    const result = (await tx.get(ref)).data() as Omit<MealResult, 'id'> | undefined;
    const other = result?.participants.find(member => member !== uid);
    if (!result?.completed_at || !result.participants.includes(uid) || !other) throw new Error('Confirm the meal before rating.');
    if (Object.hasOwn(result.scores, uid)) throw new Error('You already rated this meal.');
    tx.update(ref, { scores: { ...result.scores, [uid]: stars } });
    incrementStats(db, tx, other, id, 0, 1, stars);
  });
}
