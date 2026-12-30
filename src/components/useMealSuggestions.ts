import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { parseDiscoveryArea } from '../services/discoverDirectory';
import { areaCenter, areaLifetime, isCurrentArea, type TimedArea } from '../services/matchService';
import { mealPreferences, rankForTwo } from '../services/mealSuggestions';
import { distanceInMeters, SEARCH_RADIUS, type NearbyPlace } from '../services/nearbyPlaces';

export type MealPair = { uid: string; otherUid: string };

function useFoods(uid?: string) {
  const [foods, setFoods] = useState<string[]>([]);
  useEffect(() => {
    setFoods([]);
    if (!uid) return;
    return onSnapshot(doc(firestore, 'users', uid), { includeMetadataChanges: true }, snap => {
      const value = snap.metadata.fromCache ? null : snap.get('food_preferences');
      setFoods(Array.isArray(value) ? value : []);
    }, () => setFoods([]));
  }, [uid]);
  return foods;
}

// Discard cached, revoked or expired areas even if the picker stays open.
function useSharedArea(uid?: string) {
  const [area, setArea] = useState<TimedArea>();
  useEffect(() => {
    setArea(undefined);
    if (!uid) return;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const stop = onSnapshot(doc(firestore, 'discoveryAreas', uid), { includeMetadataChanges: true }, snap => {
      clearTimeout(expiry);
      const value = snap.metadata.fromCache ? undefined : parseDiscoveryArea(snap.data());
      if (!isCurrentArea(value)) return setArea(undefined);
      setArea(value);
      if (!('campus' in value)) {
        expiry = setTimeout(() => setArea(undefined), Math.max(0, value.updatedAt + areaLifetime - Date.now()));
      }
    }, () => setArea(undefined));
    return () => { stop(); clearTimeout(expiry); };
  }, [uid]);
  return isCurrentArea(area) ? area : undefined;
}

export function useMealSuggestions(pair: MealPair | undefined, places: NearbyPlace[]) {
  const mine = useFoods(pair?.uid);
  const theirs = useFoods(pair?.otherUid);
  const shared = useSharedArea(pair?.uid);
  const buddy = useSharedArea(shared ? pair?.otherUid : undefined);
  return useMemo(() => {
    if (!pair || !places.length) return null;
    const center = shared && buddy ? areaCenter(buddy) : null;
    const foods = mealPreferences(mine, theirs);
    if (!center && !foods.length) return null;
    const ranked = rankForTwo(places, foods, SEARCH_RADIUS,
      center ? place => distanceInMeters(place, center) : undefined);
    if (!ranked.some(row => row.reason)) return null;
    return {
      ranked, hasFood: ranked.some(row => row.foodCount > 0),
      hasOverlap: ranked.some(row => row.nearBoth),
    };
  }, [pair, places, mine, theirs, shared, buddy]);
}
