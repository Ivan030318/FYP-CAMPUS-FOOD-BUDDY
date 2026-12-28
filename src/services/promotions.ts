import {
  collection, doc, getDocFromServer, onSnapshot, query, runTransaction, serverTimestamp, setDoc,
  updateDoc, where, writeBatch, type Firestore, type Query, type Timestamp,
} from 'firebase/firestore';

export const areas = ['All campuses', 'Cyberjaya', 'Melaka'] as const;
export type Area = typeof areas[number];
export type Partner = {
  id: string; name: string; address: string; email: string;
  status: 'pending' | 'approved' | 'declined'; createdAt: Timestamp;
};
export type Promotion = {
  id: string; owner: string; name: string; address: string; title: string; terms: string;
  area: Area; kind: 'coupon' | 'ad'; endsAt: number; createdAt: Timestamp;
  status: 'pending' | 'live' | 'declined' | 'closed';
};
export type Draft = Omit<Promotion, 'id' | 'createdAt' | 'status'>;
export type Coupon = {
  id: string; promotionId: string; student: string; offer: Omit<Promotion, 'id'>;
  claimedAt: Timestamp; usedAt: Timestamp | null;
};

export function endOfDay(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const ms = Date.parse(date + 'T23:59:59.999+08:00');
  return Number.isFinite(ms) && new Date(ms + 28800000).toISOString().slice(0, 10) === date ? ms : NaN;
}

export function localDate(ms: number) {
  return new Date(ms + 28800000).toISOString().slice(0, 10);
}

export async function partnerAccount(db: Firestore, uid: string, signup?: Pick<Partner, 'name' | 'address' | 'email'>) {
  const ref = doc(db, 'partners', uid);
  const existing = await getDocFromServer(ref);
  if (existing.exists()) return { ...existing.data(), id: uid } as Partner;
  if (!signup) return null;
  await setDoc(ref, { ...signup, status: 'pending', createdAt: serverTimestamp() });
  return { ...(await getDocFromServer(ref)).data(), id: uid } as Partner;
}

function listen<T>(q: Query, receive: (list: T[]) => void, fail: () => void) {
  return onSnapshot(q, { includeMetadataChanges: true }, snap => {
    if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) {
      receive(snap.docs.map(row => ({ ...row.data(), id: row.id } as T)));
    }
  }, fail);
}

export function watchPartners(db: Firestore, receive: (list: Partner[]) => void, fail: () => void) {
  return listen<Partner>(collection(db, 'partners'), rows =>
    receive(rows.sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'))), fail);
}

export function watchPromotions(db: Firestore, scope: { owner: string } | 'admin' | 'live',
  receive: (list: Promotion[]) => void, fail: () => void) {
  const ref = collection(db, 'promotions');
  const q = scope === 'admin' ? ref : scope === 'live' ? query(ref, where('status', '==', 'live'))
    : query(ref, where('owner', '==', scope.owner));
  return listen<Promotion>(q, rows =>
    receive(rows.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))), fail);
}

export function watchWallet(db: Firestore, uid: string, receive: (list: Coupon[]) => void, fail: () => void) {
  return listen<Coupon>(query(collection(db, 'couponCodes'), where('student', '==', uid)), rows =>
    receive(rows.sort((a, b) => (b.claimedAt?.toMillis() ?? 0) - (a.claimedAt?.toMillis() ?? 0))), fail);
}

export function reviewPartner(db: Firestore, id: string, status: 'approved' | 'declined') {
  return updateDoc(doc(db, 'partners', id), { status });
}

export async function submitPromotion(db: Firestore, draft: Draft, admin: boolean) {
  const ref = doc(collection(db, 'promotions'));
  await setDoc(ref, { ...draft, status: admin ? 'live' : 'pending', createdAt: serverTimestamp() });
  return ref.id;
}

export function reviewPromotion(db: Firestore, id: string, status: 'live' | 'declined' | 'closed') {
  return updateDoc(doc(db, 'promotions', id), { status });
}

export async function claimCoupon(db: Firestore, uid: string, { id, ...offer }: Promotion) {
  const code = doc(collection(db, 'couponCodes')).id.slice(0, 12).toUpperCase();
  const batch = writeBatch(db);
  batch.set(doc(db, 'couponReceipts', uid, 'items', id), { code });
  batch.set(doc(db, 'couponCodes', code), {
    student: uid, promotionId: id, offer, claimedAt: serverTimestamp(), usedAt: null,
  });
  await batch.commit();
  return code;
}

export function cleanCode(input: string) {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

export async function lookupCoupon(db: Firestore, input: string) {
  const code = cleanCode(input);
  if (!/^[A-Z0-9]{12}$/.test(code)) throw new Error('Invalid code');
  const snap = await getDocFromServer(doc(db, 'couponCodes', code));
  if (!snap.exists()) throw new Error('Unknown code');
  return { ...snap.data(), id: code } as Coupon;
}

export async function redeemCoupon(db: Firestore, code: string, cardChecked: boolean) {
  if (!cardChecked) throw new Error('Check the student card first');
  const ref = doc(db, 'couponCodes', code);
  return runTransaction(db, async tx => {
    const coupon = (await tx.get(ref)).data() as Coupon | undefined;
    if (!coupon || coupon.usedAt || coupon.offer.endsAt <= Date.now()) throw new Error('Unavailable coupon');
    tx.update(ref, { usedAt: serverTimestamp(), cardChecked });
  });
}
