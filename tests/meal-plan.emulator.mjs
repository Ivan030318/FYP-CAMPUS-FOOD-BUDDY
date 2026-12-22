// Run against a local Firestore emulator loaded with firestore.rules:
// node tests/meal-plan.emulator.mjs [port]
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDocFromServer, getFirestore, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

const host = '127.0.0.1';
const port = Number(process.argv[2] ?? '8187');
const projectId = process.env.GCLOUD_PROJECT?.startsWith('demo-') ? process.env.GCLOUD_PROJECT : 'demo-campus-meal';
const chatId = `meal-check-${Date.now()}`;
const cafe = { name: 'Campus Cafe', latitude: 2.927, longitude: 101.642 };
const court = { name: 'Food Court', latitude: 2.929, longitude: 101.643 };
const noodles = { name: 'Noodle Shop', latitude: 2.931, longitude: 101.641 };
const base = (id) => ({ venueId: id, proposedBy: 'alex', status: 'pending', proposedAt: serverTimestamp() });
const chosen = (restaurant) => ({ status: 'confirmed', restaurant, decidedAt: serverTimestamp() });
const denied = (promise) => assert.rejects(promise, { code: 'permission-denied' });

function client(uid) {
  const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, uid);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, port, { mockUserToken: { sub: uid } });
  return {
    app, meeting: doc(db, 'chats', chatId, 'meeting', 'current'),
    arrival: (venueId) => doc(db, 'chats', chatId, 'meetingArrivals', venueId, 'participants', 'alex'),
  };
}

const seed = await fetch(`http://${host}:${port}/v1/projects/${projectId}/databases/(default)/documents/chats/${chatId}`, {
  method: 'PATCH',
  headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: { user_ids: { arrayValue: { values: ['alex', 'sam'].map(stringValue => ({ stringValue })) } } } }),
});
assert(seed.ok, await seed.text());
const alex = client('alex'), sam = client('sam'), stranger = client('stranger');

try {
  const arrival = (venueId) => ({ venueId, status: 'nearby', observedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  await denied(setDoc(alex.meeting, { ...base('duplicate'), options: [cafe, cafe] }));
  await denied(setDoc(alex.meeting, { ...base('invalid'), options: [cafe, court, { ...noodles, latitude: 120 }] }));
  await setDoc(alex.meeting, { ...base('new-meal'), options: [cafe, court, noodles] });
  assert.deepEqual((await getDocFromServer(sam.meeting)).data().options, [cafe, court, noodles]);
  await denied(getDocFromServer(stranger.meeting));
  await denied(setDoc(alex.arrival('new-meal'), arrival('new-meal')));
  await denied(updateDoc(alex.meeting, chosen(court)));
  await denied(updateDoc(sam.meeting, { status: 'confirmed', decidedAt: serverTimestamp() }));
  await denied(updateDoc(sam.meeting, chosen({ ...court, longitude: 0 })));
  await updateDoc(sam.meeting, chosen(court));
  const confirmed = (await getDocFromServer(alex.meeting)).data();
  assert.equal(confirmed.status, 'confirmed');
  assert.deepEqual(confirmed.restaurant, court);
  await denied(updateDoc(sam.meeting, chosen(cafe)));
  await setDoc(alex.arrival('new-meal'), arrival('new-meal'));
  assert.equal((await getDocFromServer(sam.arrival('new-meal'))).data().status, 'nearby');
  await denied(setDoc(alex.arrival('other-meal'), arrival('other-meal')));

  await setDoc(alex.meeting, { ...base('decline-meal'), options: [cafe, court] });
  await updateDoc(sam.meeting, { status: 'declined', decidedAt: serverTimestamp() });
  await denied(setDoc(alex.arrival('decline-meal'), arrival('decline-meal')));
  await setDoc(alex.meeting, { ...base('legacy-meal'), ...cafe });
  await updateDoc(sam.meeting, { status: 'confirmed', decidedAt: serverTimestamp() });
  await setDoc(alex.arrival('legacy-meal'), arrival('legacy-meal'));
  console.log('PASS: two chat members can propose and confirm; arrival opens only for the confirmed meal; single-restaurant plans still work.');
} finally {
  await Promise.all([alex, sam, stranger].map(({ app }) => deleteApp(app)));
}
