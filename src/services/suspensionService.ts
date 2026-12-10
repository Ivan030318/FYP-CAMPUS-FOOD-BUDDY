import { collection, deleteDoc, doc, getDoc, onSnapshot, query, type Unsubscribe } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import type { AccountSuspension } from '../types';

const suspensionsCol = collection(firestore, 'accountSuspensions');

export async function getMySuspension(uid: string): Promise<AccountSuspension | null> {
  const snapshot = await getDoc(doc(suspensionsCol, uid));
  return snapshot.exists() ? (snapshot.data() as AccountSuspension) : null;
}

export function subscribeToSuspensions(
  callback: (suspensions: AccountSuspension[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(suspensionsCol),
    (snapshot) => callback(
      snapshot.docs
        .map((item) => item.data() as AccountSuspension)
        .sort((first, second) => second.suspended_at - first.suspended_at)
    ),
    onError
  );
}

export async function restoreAccount(userId: string): Promise<void> {
  await deleteDoc(doc(suspensionsCol, userId));
}
