import { and, collection, getDocs, or, query, where, type Firestore } from 'firebase/firestore';
import type { FoodBuddyRequest } from '../types';

/** Both directions of a request use the same document. */
export function getBuddyRequestId(firstUid: string, secondUid: string): string {
  return [firstUid, secondUid].sort().join('_');
}

export async function findBuddyRequest(
  db: Firestore, uid: string, otherUid: string
): Promise<FoodBuddyRequest | null> {
  // Query the two possible directions. Looking up the ID directly would
  // require reading a missing document before a first invitation.
  const match = await getDocs(query(collection(db, 'foodBuddyRequests'), or(
    and(where('requester_id', '==', uid), where('recipient_id', '==', otherUid)),
    and(where('requester_id', '==', otherUid), where('recipient_id', '==', uid))
  )));
  const requestId = getBuddyRequestId(uid, otherUid);
  const row = match.docs.find(item => item.id === requestId);
  return row ? { ...row.data(), request_id: row.id } as FoodBuddyRequest : null;
}
