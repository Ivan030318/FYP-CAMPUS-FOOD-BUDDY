import { and, collection, documentId, getDocs, or, query, where, type Firestore } from 'firebase/firestore';
import type { FoodBuddyRequest } from '../types';

/** Both directions of a request use the same document. */
export function getBuddyRequestId(firstUid: string, secondUid: string): string {
  return [firstUid, secondUid].sort().join('_');
}

export async function findBuddyRequest(
  db: Firestore, uid: string, otherUid: string
): Promise<FoodBuddyRequest | null> {
  // A direct get on a missing request is denied by the privacy rules.
  // Keep the participant filter, but only download the relevant pair.
  const match = await getDocs(query(collection(db, 'foodBuddyRequests'), and(
    where(documentId(), '==', getBuddyRequestId(uid, otherUid)),
    or(where('requester_id', '==', uid), where('recipient_id', '==', uid))
  )));
  const row = match.docs[0];
  return row ? { ...row.data(), request_id: row.id } as FoodBuddyRequest : null;
}
