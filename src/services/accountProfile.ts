import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import type { PrivateUserData, PublicUserProfile, UserProfile } from '../types';

/** Repair interrupted signups without replacing an existing profile or block list. */
export async function ensureUserProfile(
  db: Firestore, uid: string, email: string, displayName: string | null
): Promise<UserProfile> {
  const publicRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'privateUsers', uid);
  const name = displayName?.trim() ?? '';
  return runTransaction(db, async tx => {
    const [publicSnap, privateSnap] = await Promise.all([tx.get(publicRef), tx.get(privateRef)]);
    const profile: PublicUserProfile = publicSnap.exists() ? publicSnap.data() as PublicUserProfile : {
      user_id: uid,
      display_name: name.length >= 2 ? name.slice(0, 50) : 'Student',
      profile_photo_url: null,
      food_preferences: [],
      available_meal_times: [],
      dining_location: '',
      created_at: Date.now(),
    };
    const account: PrivateUserData = privateSnap.exists() ? privateSnap.data() as PrivateUserData : {
      university_email: email.trim().toLowerCase(),
      blocked_users: publicSnap.data()?.blocked_users ?? [],
    };
    if (!publicSnap.exists()) tx.set(publicRef, profile);
    if (!privateSnap.exists()) tx.set(privateRef, account);
    return { ...profile, ...account };
  });
}
