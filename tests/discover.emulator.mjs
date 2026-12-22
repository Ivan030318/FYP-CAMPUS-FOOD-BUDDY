import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, getDocs, getFirestore, doc, setDoc, updateDoc } from 'firebase/firestore';
import { getDiscoverDirectory } from '../src/services/discoverDirectory.ts';
import { buildMatchList, specificFoods } from '../src/services/matchService.ts';

const profiles = [
  ['self', 'Lunch', 'Asian Food'], ['all', 'Lunch', 'Asian Food'],
  ['meal', 'Lunch', 'Vegetarian Food'], ['food', 'Dinner', 'Asian Food'],
  ['location', 'Dinner', 'Vegetarian Food'], ['blocked', 'Lunch', 'Asian Food'],
  ['requested', 'Lunch', 'Asian Food'], ['flexible', 'Dinner', 'No Specific Preference'],
].map(([user_id, meal, food]) => ({
  user_id, display_name: user_id, available_meal_times: [meal], food_preferences: [food],
  dining_location: 'Cafe', profile_photo_url: null, created_at: 100,
}));
const apps = [];
try {
  const clients = profiles.map(profile => {
    const app = initializeApp({ projectId: 'demo-campus-dining', apiKey: 'demo-key', appId: 'demo-app' }, profile.user_id);
    apps.push(app);
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', Number(process.argv[2] ?? '8207'), { mockUserToken: { sub: profile.user_id } });
    return db;
  });
  await Promise.all(profiles.map((profile, i) => setDoc(doc(clients[i], 'users', profile.user_id), profile)));
  const optIn = { discover_again_at: Date.now() };
  const mine = doc(clients[1], 'users', 'all');
  const denied = fn => assert.rejects(fn, { code: 'permission-denied' });
  await denied(() => updateDoc(doc(clients[0], 'users', 'all'), optIn));
  await denied(() => updateDoc(mine, { discover_again_at: Date.now() + 86400000 }));
  await updateDoc(mine, optIn);
  await denied(() => updateDoc(mine, { discover_again_at: optIn.discover_again_at + 1 }));
  await updateDoc(mine, { bio: 'Lunch' });
  const refreshed = await getDiscoverDirectory(clients[0], 'self', ['Lunch'], []);
  assert.equal(refreshed.find(p => p.user_id === 'all').discover_again_at, optIn.discover_again_at);
  const fullDirectory = (await getDocs(collection(clients[0], 'users'))).docs.map(row => row.data());
  const ids = matches => matches.map(m => [m.profile.user_id, m.score]);
  for (const food of ['Asian Food', 'No Specific Preference']) {
    const me = { ...profiles[0], food_preferences: [food], blocked_users: ['blocked'] };
    const candidates = await getDiscoverDirectory(clients[0], me.user_id, me.available_meal_times, specificFoods(me));
    const matches = list => buildMatchList(me, list, ['requested']);
    assert.deepEqual(ids(matches(candidates)), ids(matches(fullDirectory)));
    assert(!candidates.some(p => ['self', 'location', 'flexible'].includes(p.user_id)));
    assert.equal(candidates.some(p => p.user_id === 'food'), food === 'Asian Food');
    assert.equal(candidates.filter(p => p.user_id === 'all').length, 1);
    assert(candidates.some(p => p.user_id === 'meal'));
  }
  console.log('PASS: Discover fetches meal or food overlaps with the same scored results as a full scan');
} finally {
  await Promise.all(apps.map(deleteApp));
}
