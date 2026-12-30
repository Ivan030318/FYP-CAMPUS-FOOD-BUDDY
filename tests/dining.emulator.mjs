// Run against a local Firestore emulator with this project's firestore.rules.
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDocFromServer, getDocsFromServer, getFirestore, increment, runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { getEarlierMessages, mergeLivePage, mergeMessages, subscribeToMessages } from '../src/services/chatMessages.ts';
import { latestMealCompletion } from '../src/services/discoverDirectory.ts';
import { findBuddyRequest, getBuddyRequestId } from '../src/services/requestLookup.ts';
import { ensureUserProfile } from '../src/services/accountProfile.ts';
import { checkMealReplacement, confirmMealFinished, rateMealBuddy, watchDiningHistory } from '../src/services/diningService.ts';

const port = Number(process.argv[2] ?? '8207');
const host = '127.0.0.1';
const projectId = 'demo-campus-dining';
const stamp = Date.now().toString();
const first = 'alex' + stamp, second = 'sam' + stamp, visitor = 'jules' + stamp;
const chatId = `${first}_${second}`;
const mealId = `meal-${stamp}`;
const another = `another-${stamp}`;
const cafe = { name: 'Campus Cafe', latitude: 2.927, longitude: 101.64 };
const denied = fn => assert.rejects(fn, { code: 'permission-denied' });
const applications = [];
function user(uid) {
  const app = initializeApp({ projectId, apiKey: 'demo-api', appId: 'demo-app' }, uid);
  applications.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, port, { mockUserToken: { sub: uid } });
  return db;
}
const alex = user(first), sam = user(second), jules = user(visitor);
const meal = db => doc(db, 'mealResults', mealId);
const stats = (db, uid) => doc(db, 'diningStats', uid);
const photo = (db, uid) => doc(db, 'profilePhotos', uid);
const current = db => doc(db, 'chats', chatId, 'meeting', 'current');
const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';
const seed = await fetch(`http://${host}:${port}/v1/projects/${projectId}/databases/(default)/documents/chats/${chatId}`, {
  method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: { user_ids: { arrayValue: { values: [first, second].map(stringValue => ({ stringValue })) } } } }),
});
assert(seed.ok, await seed.text());
const propose = (id, venue = cafe) => setDoc(current(alex), { ...venue, venueId: id, proposedBy: first, status: 'pending', proposedAt: serverTimestamp() });
const accept = () => updateDoc(current(sam), { status: 'confirmed', decidedAt: serverTimestamp() });

try {
  // Retry while another device finishes registration. Neither existing half
  // of a split profile should be overwritten on a later login.
  const publicRef = doc(alex, 'users', first);
  const privateRef = doc(alex, 'privateUsers', first);
  const attempt = () => ensureUserProfile(alex, first, 'ALEX@example.test', 'Alex');
  const [initial, retried] = await Promise.all([attempt(), attempt()]);
  assert.equal(initial.created_at, retried.created_at);
  assert.equal(initial.university_email, 'alex@example.test');
  assert.equal('university_email' in (await getDocFromServer(publicRef)).data(), false);
  await updateDoc(publicRef, { food_preferences: ['Asian Food'] });
  await updateDoc(privateRef, { blocked_users: [visitor] });
  const recovered = await ensureUserProfile(alex, first, 'other@example.test', 'New name');
  assert.equal(recovered.display_name, 'Alex');
  assert.equal(recovered.university_email, 'alex@example.test');
  assert.deepEqual(recovered.food_preferences, ['Asian Food']);
  assert.deepEqual(recovered.blocked_users, [visitor]);
  await setDoc(doc(sam, 'privateUsers', second), { university_email: 'sam@example.test', blocked_users: [visitor] });
  const repaired = await ensureUserProfile(sam, second, 'sam@example.test', null);
  assert.equal(repaired.display_name, 'Student');
  assert.deepEqual(repaired.blocked_users, [visitor]);
  console.log('PASS: concurrent signup, private profile isolation and recovery');

  await setDoc(photo(alex, first), { image: jpeg });
  assert.equal((await getDocFromServer(photo(jules, first))).data().image, jpeg);
  await denied(getDocsFromServer(collection(jules, 'profilePhotos')));
  await denied(setDoc(photo(jules, first), { image: jpeg }));
  await denied(setDoc(photo(alex, first), { image: 'data:image/svg+xml;base64,ZGF0YQ==' }));
  await denied(setDoc(photo(alex, first), { image: `data:image/jpeg;base64,${'A'.repeat(180000)}` }));
  await deleteDoc(photo(alex, first));
  assert.equal((await getDocFromServer(photo(jules, first))).exists(), false);

  assert.equal(await findBuddyRequest(alex, first, second), null);
  const requestId = getBuddyRequestId(first, second);
  const requestRef = db => doc(db, 'foodBuddyRequests', requestId);
  await setDoc(requestRef(alex), {
    requester_id: first, recipient_id: second, participant_ids: [first, second].sort(),
    status: 'pending', created_at: Date.now(),
  });
  assert.equal((await findBuddyRequest(sam, second, first)).status, 'pending');
  assert.equal((await findBuddyRequest(alex, first, second)).request_id, requestId);
  assert.equal(await findBuddyRequest(alex, first, visitor), null);
  const past = Date.now() - 8 * 86400000;
  await denied(() => updateDoc(requestRef(sam), { status: 'rejected', responded_at: past }));
  await updateDoc(requestRef(sam), { status: 'rejected', responded_at: Date.now() });
  assert.equal((await findBuddyRequest(alex, first, second)).status, 'rejected');
  const retry = { participant_ids: [first, second].sort(), requester_id: second, recipient_id: first,
    status: 'pending', created_at: Date.now() };
  await denied(() => setDoc(requestRef(sam), retry));
  const aged = await fetch(`http://${host}:${port}/v1/projects/${projectId}/databases/(default)/documents/foodBuddyRequests/${requestId}?updateMask.fieldPaths=responded_at`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { responded_at: { integerValue: String(past) } } }),
  });
  assert(aged.ok, await aged.text());
  const block = doc(alex, 'blocks', first + '_' + second);
  await setDoc(block, { blocker_id: first, blocked_id: second, created_at: Date.now() });
  await denied(() => setDoc(requestRef(sam), retry));
  await deleteDoc(block);
  await setDoc(requestRef(sam), retry);
  await denied(() => setDoc(requestRef(sam), retry));
  assert.equal((await findBuddyRequest(alex, first, second)).responded_at, undefined);
  console.log('PASS: invite lookup for absent, sent, received and declined requests');

  const message = i => doc(sam, 'chats', chatId, 'messages', 'm' + String(i).padStart(3, '0'));
  const body = i => ({ sender_id: second, chat_id: chatId, text_content: 'Hello ' + i, sent_at: 1000 + Math.floor(i / 3) });
  const batch = writeBatch(sam);
  for (let i = 0; i < 85; i++) batch.set(message(i), body(i));
  await batch.commit();
  const pageWithLast = last => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { stop(); reject(new Error('Missing message ' + last)); }, 10000);
    const stop = subscribeToMessages(alex, chatId, (page, cached) => {
      if (cached || page.messages.at(-1)?.message_id !== last) return;
      clearTimeout(timer);
      stop();
      resolve(page);
    }, error => { clearTimeout(timer); stop(); reject(error); });
  });
  const latest = await pageWithLast('m084');
  assert.equal(latest.messages.length, 40);
  assert.equal(latest.hasEarlier, true);
  const middle = await getEarlierMessages(alex, chatId, latest.messages[0]);
  const oldest = await getEarlierMessages(alex, chatId, middle.messages[0]);
  assert.equal(middle.messages.length, 40);
  assert.equal(oldest.messages.length, 5);
  assert.equal(oldest.hasEarlier, false);
  const historyRows = [...oldest.messages, ...middle.messages, ...latest.messages];
  assert.deepEqual(historyRows.map(row => row.message_id), Array.from({ length: 85 }, (_, i) => message(i).id));
  const incoming = pageWithLast('m085');
  await setDoc(message(85), body(85));
  const merged = mergeLivePage({ messages: historyRows, hasEarlier: false }, await incoming);
  assert.equal(merged.messages.length, 86);
  assert.equal(merged.hasEarlier, false);
  assert.deepEqual(mergeMessages(merged.messages, middle.messages), merged.messages);
  assert.deepEqual(mergeLivePage(oldest, latest), latest);
  console.log('PASS: chat pagination with tied timestamps, live updates, deduplication and reconnect cursor');

  await propose(mealId);
  await assert.rejects(confirmMealFinished(alex, chatId, mealId, first), /no longer confirmed/);
  await accept();
  const checkPlan = db => runTransaction(db, tx => checkMealReplacement(db, tx, mealId));
  await checkPlan(sam);
  await confirmMealFinished(alex, chatId, mealId, first);
  await assert.rejects(checkPlan(sam), /Both buddies/);
  await assert.rejects(checkPlan(alex), /Both buddies/);
  await denied(propose(another));
  await denied(setDoc(current(sam), { ...cafe, venueId: another, proposedBy: second,
    status: 'pending', proposedAt: serverTimestamp() }));
  assert.equal((await getDocFromServer(current(sam))).data().venueId, mealId);
  assert.equal((await getDocFromServer(meal(alex))).data().completed_at, null);
  assert.equal((await getDocFromServer(stats(alex, first))).exists(), false);
  await denied(getDocFromServer(meal(jules)));
  await assert.rejects(rateMealBuddy(alex, mealId, first, 5), /before rating/);
  await denied(updateDoc(meal(alex), { finished_by: [first, second], completed_at: serverTimestamp() }));
  await denied(updateDoc(meal(sam), { finished_by: [first, second], completed_at: serverTimestamp() }));
  await denied(setDoc(stats(alex, first), { meals: 900, ratings: 1, stars: 5, last_meal: mealId }));

  assert.equal(await latestMealCompletion(alex, chatId), undefined);
  await confirmMealFinished(sam, chatId, mealId, second);
  assert.ok(await latestMealCompletion(alex, chatId));
  await confirmMealFinished(sam, chatId, mealId, second);
  for (const uid of [first, second]) {
    const data = (await getDocFromServer(stats(jules, uid))).data();
    assert.deepEqual(data, { meals: 1, ratings: 0, stars: 0, last_meal: mealId });
  }
  await denied(updateDoc(meal(alex), { scores: { [first]: 5 } }));
  const forgedRating = writeBatch(alex);
  forgedRating.update(meal(alex), { scores: { [first]: 5 } });
  forgedRating.update(stats(alex, first), { ratings: increment(1), stars: increment(5) });
  await denied(forgedRating.commit());
  await rateMealBuddy(alex, mealId, first, 4);
  await assert.rejects(rateMealBuddy(alex, mealId, first, 3), /already rated/);
  assert.equal((await getDocFromServer(stats(jules, second))).data().stars, 4);
  assert.equal((await getDocFromServer(stats(jules, first))).data().stars, 0);

  await checkPlan(alex);
  await propose(another, { ...cafe, name: 'Food Court' });
  await accept();
  // The old meal remains rateable after the current restaurant moves on.
  await rateMealBuddy(sam, mealId, second, 5);
  assert.equal(await latestMealCompletion(alex, chatId), undefined);
  await Promise.all([confirmMealFinished(alex, chatId, another, first), confirmMealFinished(sam, chatId, another, second)]);
  await rateMealBuddy(alex, another, first, 2);
  const aggregate = (await getDocFromServer(stats(jules, second))).data();
  assert.equal(aggregate.meals, 2);
  assert.equal(aggregate.ratings, 2);
  assert.equal(aggregate.stars / aggregate.ratings, 3);
  const history = await new Promise((resolve, reject) => {
    const done = (error, rows) => { clearTimeout(timer); unsubscribe(); if (error) reject(error); else resolve(rows); };
    const unsubscribe = watchDiningHistory(alex, first, rows => { if (rows.length === 2) done(null, rows); }, error => done(error));
    const timer = setTimeout(() => done(new Error('Did not receive both completed meals.')), 10000);
  });
  assert.deepEqual(history.map(item => item.id), [another, mealId]);
  console.log('PASS: photo ownership and size limits; two-party completion and count integrity; one rating per meal; public summary and private history');
} finally { await Promise.all(applications.map(deleteApp)); }
