import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, getDocs, getFirestore, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getDiscoverDirectory, readBuddyAreas, readDiscoveryArea, saveDiscoveryArea, watchDiscoveryArea } from '../src/services/discoverDirectory.ts';
import { setTimeout as delay } from 'node:timers/promises';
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
  const home = { campus: 'cyberjaya' };
  const areaRef = doc(clients[1], 'discoveryAreas', 'all');
  const otherRef = doc(clients[0], 'discoveryAreas', 'all');
  await saveDiscoveryArea(clients[1], 'all', home);
  await denied(() => getDoc(otherRef));
  await denied(() => saveDiscoveryArea(clients[0], 'all', home));
  await denied(() => saveDiscoveryArea(clients[1], 'all', { campus: 'other' }));
  await denied(() => saveDiscoveryArea(clients[1], 'all', { ...home, latitude: 2.9198 }));
  await denied(() => saveDiscoveryArea(clients[1], 'all', { latCell: 42.8, lonCell: 1 }));
  await denied(() => setDoc(areaRef, { latCell: 18001, lonCell: 1, updatedAt: serverTimestamp() }));
  await denied(() => setDoc(areaRef, { ...home, updatedAt: new Date(0) }));
  await saveDiscoveryArea(clients[0], 'self', home);
  await denied(() => getDocs(collection(clients[0], 'discoveryAreas')));
  assert.equal((await readDiscoveryArea(clients[0], 'all')).campus, 'cyberjaya');
  await saveDiscoveryArea(clients[1], 'all', { latCell: 585, lonCell: 20328 });
  assert.equal((await readDiscoveryArea(clients[0], 'all')).latCell, 585);
  await denied(() => saveDiscoveryArea(clients[0], 'all', null));
  await saveDiscoveryArea(clients[1], 'all', null);
  assert.equal(await readDiscoveryArea(clients[1], 'all'), undefined);
  assert.equal((await readBuddyAreas(clients[0], ['all'])).size, 0);
  await Promise.all(profiles.map(({ user_id }, i) =>
    saveDiscoveryArea(clients[i], user_id, i === 3 ? { campus: 'melaka' } : home)));
  const areas = await readBuddyAreas(clients[0], profiles.map(p => p.user_id));
  assert.equal(areas.size, profiles.length);
  const fullDirectory = (await getDocs(collection(clients[0], 'users'))).docs.map(row => row.data());
  const ids = matches => matches.map(m => [m.profile.user_id, m.score]);
  for (const food of ['Asian Food', 'No Specific Preference']) {
    const me = { ...profiles[0], food_preferences: [food], blocked_users: ['blocked'] };
    const candidates = await getDiscoverDirectory(clients[0], me.user_id, me.available_meal_times, specificFoods(me));
    const matches = list => buildMatchList(me, list, areas, 5, ['requested']);
    assert.deepEqual(matches(candidates).map(m => m.profile.user_id), ['all', 'meal']);
    assert.deepEqual(ids(matches(candidates)), ids(matches(fullDirectory)));
    assert(!candidates.some(p => ['self', 'location', 'flexible'].includes(p.user_id)));
    assert.equal(candidates.some(p => p.user_id === 'food'), food === 'Asian Food');
    assert.equal(candidates.filter(p => p.user_id === 'all').length, 1);
    assert(candidates.some(p => p.user_id === 'meal'));
  }
  let visible;
  const stop = watchDiscoveryArea(clients[0], 'all', area => { visible = area; }, 300);
  try {
    for (let i = 0; i < 100 && !visible; i++) await delay(50);
    assert.equal(visible?.campus, 'cyberjaya');
    await setDoc(doc(clients[1], 'blocks', 'all_self'), { blocker_id: 'all', blocked_id: 'self', created_at: Date.now() });
    // The area itself was not edited. It must still disappear from an open picker.
    await delay(1500);
    assert.equal(visible, undefined);
  } finally {
    stop();
  }
  await denied(() => getDoc(otherRef));
  await denied(() => readDiscoveryArea(clients[1], 'self'));
  assert.equal((await readBuddyAreas(clients[0], ['all', 'meal'])).size, 1);
  console.log('PASS: Discover fetches meal or food overlaps with the same scored results as a full scan');
} finally {
  await Promise.all(apps.map(deleteApp));
}
