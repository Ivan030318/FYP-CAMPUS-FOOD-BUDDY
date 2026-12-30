import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, getDocs, getDoc, getFirestore, doc, setDoc,
  updateDoc, serverTimestamp, query, where, deleteDoc } from 'firebase/firestore';
import { partnerAccount, submitPromotion, reviewPartner, reviewPromotion, claimCoupon,
  lookupCoupon, redeemCoupon, watchWallet, watchPromotions, endOfDay } from '../src/services/promotions.ts';
import { ensureUserProfile } from '../src/services/accountProfile.ts';

const port = Number(process.argv[2] || 8227);
const projectId = 'demo-campus-dining';
const apps = [];
function client(uid, verified = false) {
  const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'test' }, uid + verified);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', port, { mockUserToken: {
    sub: uid, email: uid + '@example.com', email_verified: verified,
  } });
  return db;
}
const denied = action => assert.rejects(action, { code: 'permission-denied' });
const first = subscribe => new Promise((resolve, reject) => {
  const cancel = subscribe(values => { cancel(); resolve(values); }, () => { cancel(); reject(new Error('Subscription failed')); });
});
try {
  const admin = client('manager'), student = client('learner'), other = client('second');
  const shop = client('restaurant', true), rival = client('rival', true);
  const seed = await fetch('http://127.0.0.1:' + port + '/v1/projects/' + projectId +
    '/databases/(default)/documents/adminUsers/manager', {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { role: { stringValue: 'admin' } } }),
  });
  assert.ok(seed.ok);
  await ensureUserProfile(student, 'learner', 'learner@example.com', 'Learner');
  await ensureUserProfile(other, 'second', 'second@example.com', 'Second');
  const info = { name: 'Lunch Club', address: 'Campus road', email: 'restaurant@example.com' };
  await denied(() => partnerAccount(student, 'learner', { ...info, email: 'learner@example.com' }));
  assert.equal((await partnerAccount(shop, 'restaurant', info)).status, 'pending');
  await partnerAccount(rival, 'rival', { ...info, email: 'rival@example.com' });
  await denied(() => reviewPartner(shop, 'restaurant', 'approved'));
  await denied(() => getDocs(collection(shop, 'users')));
  await denied(() => getDoc(doc(student, 'partners', 'restaurant')));
  await denied(() => ensureUserProfile(shop, 'restaurant', info.email, info.name));
  const draft = { owner: 'restaurant', name: info.name, address: info.address, title: 'RM 5 off',
    terms: 'Minimum spend RM 15', kind: 'coupon', endsAt: Date.now() + 86400000 };
  await denied(() => submitPromotion(shop, draft, false));
  await reviewPartner(admin, 'restaurant', 'approved');
  await reviewPartner(admin, 'rival', 'approved');
  const unverified = client('restaurant');
  await denied(() => submitPromotion(unverified, draft, false));
  await denied(() => submitPromotion(shop, draft, true));
  await denied(() => submitPromotion(shop, { ...draft, name: 'Another shop' }, false));
  await denied(() => submitPromotion(rival, draft, false));
  await denied(() => submitPromotion(shop, { ...draft, area: 'Restricted' }, false));
  const id = await submitPromotion(shop, draft, false);
  const read = async (db, id) => ({ ...(await getDoc(doc(db, 'promotions', id))).data(), id });
  await denied(() => read(student, id));
  await denied(() => reviewPromotion(shop, id, 'live'));
  await reviewPromotion(admin, id, 'live');
  const coupon = await read(student, id);
  assert.ok(!('area' in coupon));
  const promo = { ...draft, kind: 'ad' };
  const ad = await submitPromotion(shop, promo, false);
  await reviewPromotion(admin, ad, 'declined');
  await denied(() => reviewPromotion(admin, ad, 'live'));
  const official = await submitPromotion(admin, { ...promo, owner: 'platform' }, true);
  const officialCoupon = await submitPromotion(admin, { ...draft, owner: 'platform' }, true);
  const live = await first((ok, fail) => watchPromotions(student, 'live', ok, fail));
  assert.equal(live.length, 3);
  const assigned = await submitPromotion(admin, { ...draft, title: 'Partner lunch' }, true);
  const own = await first((ok, fail) => watchPromotions(shop, { owner: 'restaurant' }, ok, fail));
  assert.ok(own.some(p => p.id === assigned));
  assert.ok(!own.some(p => p.id === official));
  await reviewPromotion(admin, assigned, 'closed');
  await denied(() => claimCoupon(student, 'learner', { ...coupon, title: 'Fake' }));
  const advert = await read(student, official);
  await denied(() => claimCoupon(student, 'learner', advert));
  await denied(() => claimCoupon(shop, 'restaurant', coupon));
  await denied(() => claimCoupon(other, 'learner', coupon));
  await denied(() => setDoc(doc(student, 'couponCodes', 'TESTCODE1234'), {
    offer: draft, student: 'learner', promotionId: id, claimedAt: serverTimestamp(), usedAt: null,
  }));
  await denied(() => submitPromotion(admin, { ...draft, endsAt: 100 }, true));
  const code = await claimCoupon(student, 'learner', coupon);
  await denied(() => claimCoupon(student, 'learner', coupon));
  assert.equal((await first((ok, fail) => watchWallet(student, 'learner', ok, fail))).length, 1);
  await denied(() => getDocs(query(collection(other, 'couponCodes'), where('student', '==', 'learner'))));
  await denied(() => getDocs(collection(shop, 'couponCodes')));
  await denied(() => lookupCoupon(rival, code));
  await denied(() => lookupCoupon(unverified, code));
  await denied(() => lookupCoupon(other, code));
  await denied(() => updateDoc(doc(student, 'couponCodes', code), { usedAt: serverTimestamp(), cardChecked: true }));
  await denied(() => updateDoc(doc(shop, 'couponCodes', code), { usedAt: serverTimestamp() }));
  await denied(() => deleteDoc(doc(student, 'couponReceipts', 'learner', 'items', id)));
  await denied(() => reviewPromotion(rival, id, 'closed'));
  await reviewPromotion(shop, id, 'closed');
  await denied(() => claimCoupon(other, 'second', coupon));
  assert.equal((await lookupCoupon(shop, code.toLowerCase())).offer.title, draft.title);
  await assert.rejects(() => redeemCoupon(shop, code, false));
  const concurrent = await Promise.allSettled([redeemCoupon(shop, code, true), redeemCoupon(shop, code, true)]);
  assert.equal(concurrent.filter(r => r.status === 'fulfilled').length, 1);
  assert.ok((await lookupCoupon(student, code)).usedAt);
  await denied(() => updateDoc(doc(shop, 'couponCodes', code), { usedAt: serverTimestamp(), cardChecked: true }));
  // An earlier release stored a campus field. Claims must preserve the full original snapshot.
  const legacy = await fetch('http://127.0.0.1:' + port + '/v1/projects/' + projectId +
    '/databases/(default)/documents/promotions/' + officialCoupon + '?updateMask.fieldPaths=area', {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { area: { stringValue: 'Cyberjaya' } } }),
  });
  assert.ok(legacy.ok);
  const platformCode = await claimCoupon(student, 'learner', await read(student, officialCoupon));
  assert.equal((await lookupCoupon(student, platformCode)).offer.area, 'Cyberjaya');
  await denied(() => lookupCoupon(shop, platformCode));
  await redeemCoupon(admin, platformCode, true);
  assert.ok(Number.isNaN(endOfDay('2027-02-29')));
  assert.equal(endOfDay('2028-02-29'), Date.parse('2028-02-29T15:59:59.999Z'));
  console.log('PASS: partner isolation, review, ads, student wallet, in-person ID checks and single-use redemption');
} finally {
  await Promise.all(apps.map(deleteApp));
}
