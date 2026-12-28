export type Portal = 'student' | 'restaurant' | 'admin';

// URLs select the sign-in form. Only server records establish the account role.
export function portalFromPath(path: string): Portal {
  switch (path.replace(/\/+$/, '')) {
    case '/restaurant': return 'restaurant';
    case '/admin': return 'admin';
    default: return 'student';
  }
}

export function nativePortal(url: string | null | undefined): Portal | null {
  if (!url) return null;
  const path = url.split(/[?#]/, 1)[0]
    .replace(/^exps?:\/\/[^/]+\/--\//, '/')
    .replace(/^campusfoodbuddy:\/\/\/?/, '/')
    .replace(/\/+$/, '');
  if (path === '/student') return 'student';
  return path === '/restaurant' || path === '/admin' ? portalFromPath(path) : null;
}

export function accountPortal(isAdmin: boolean, hasRestaurant: boolean): Portal {
  return isAdmin ? 'admin' : hasRestaurant ? 'restaurant' : 'student';
}

export async function verifyPortal<T>(portal: Portal, readAdmin: () => Promise<boolean>,
  readRestaurant: () => Promise<T | null>, signOut: () => Promise<void>) {
  try {
    const [admin, partner] = await Promise.all([readAdmin(), readRestaurant()]);
    if (accountPortal(admin, !!partner) !== portal) {
      throw Object.assign(new Error('Wrong sign-in page'), { code: 'portal/mismatch' });
    }
    return { admin, partner };
  } catch (error) {
    await signOut();
    throw error;
  }
}
