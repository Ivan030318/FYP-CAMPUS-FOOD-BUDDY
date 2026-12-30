export type AlertAction = 'enable' | 'disable' | 'refresh';
export type AlertState = 'on' | 'off' | 'blocked' | 'pending' | 'error' | 'loading' | 'unavailable';
export type Registration = { installation: string; enabled: boolean; updatedAt: number };

interface Dependencies {
  read(uid: string): Promise<Registration | null>;
  write(uid: string, registration: Registration | null): Promise<void>;
  newId(): string;
  permission(prompt: boolean): Promise<boolean>;
  getToken(): Promise<string>;
  save(uid: string, installation: string, token: string | null): Promise<void>;
}

export function createAlertPreferences(deps: Dependencies) {
  async function apply(uid: string, action: AlertAction): Promise<AlertState> {
    const current = await deps.read(uid);
    if (!current && action !== 'enable') return 'off';

    async function remove(registration: Registration) {
      // An interrupted opt-out must be retried, never restored as an opt-in.
      await deps.write(uid, { ...registration, enabled: false });
      try {
        await deps.save(uid, registration.installation, null);
        await deps.write(uid, null);
        return true;
      } catch {
        return false;
      }
    }

    if (current && (action === 'disable' || !current.enabled)) {
      if (!await remove(current)) return 'pending';
      if (action !== 'enable') return 'off';
    }
    const permitted = await deps.permission(action === 'enable');
    if (!permitted) {
      if (current?.enabled && !await remove(current)) return 'pending';
      return 'blocked';
    }
    if (action === 'refresh' && current?.enabled && Date.now() - current.updatedAt < 86400000) return 'on';
    const token = await deps.getToken();
    const installation = current?.installation ?? deps.newId();
    if (!current?.enabled) {
      // Leave a cleanup record if the server accepts the call but the response is lost.
      await deps.write(uid, { installation, enabled: false, updatedAt: 0 });
    }
    await deps.save(uid, installation, token);
    await deps.write(uid, { installation, enabled: true, updatedAt: Date.now() });
    return 'on';
  }

  // Returning from the native permission dialog also triggers an app refresh.
  let previous = Promise.resolve();
  return (uid: string, action: AlertAction) => {
    const result = previous.then(() => apply(uid, action));
    previous = result.then(() => undefined, () => undefined);
    return result;
  };
}
