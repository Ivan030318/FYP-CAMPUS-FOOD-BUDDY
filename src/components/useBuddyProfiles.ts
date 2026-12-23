import { useEffect, useState } from 'react';
import { getUsersByIds } from '../services/userService';
import type { PublicUserProfile } from '../types';

// Unread counts, message timestamps and row order change more often than the
// participants. Only read profiles again when the set changes or on refresh.
export function useBuddyProfiles(ids: string[], refreshKey: number) {
  const [users, setUsers] = useState<Record<string, PublicUserProfile>>({});
  const key = JSON.stringify([...new Set(ids)].sort());
  useEffect(() => {
    let active = true;
    const userIds: string[] = JSON.parse(key);
    void getUsersByIds(userIds).then(result => {
      if (active) setUsers(result);
    });
    return () => { active = false; };
  }, [key, refreshKey]);
  return users;
}
