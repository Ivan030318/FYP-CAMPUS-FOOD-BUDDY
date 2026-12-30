import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { collection, doc } from 'firebase/firestore';
import { app, auth, firestore } from '../config/firebase';
import { createAlertPreferences, type AlertAction, type AlertState, type Registration } from './phoneAlertPreferences';

const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
const available = process.env.EXPO_PUBLIC_ENABLE_PUSH_NOTIFICATIONS === 'true'
  && (Platform.OS === 'android' || Platform.OS === 'ios')
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  && typeof projectId === 'string' && projectId.length > 0;

const key = (uid: string) => 'campus-food-buddy:alerts:' + uid;
async function bounded<T>(work: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Timed out')), ms);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

const update = createAlertPreferences({
  async read(uid) {
    const value = await AsyncStorage.getItem(key(uid));
    return value ? JSON.parse(value) as Registration : null;
  },
  write: (uid, registration) => registration
    ? AsyncStorage.setItem(key(uid), JSON.stringify(registration))
    : AsyncStorage.removeItem(key(uid)),
  newId: () => doc(collection(firestore, 'pushDevices')).id,
  async permission(prompt) {
    const notifications = await import('expo-notifications');
    if (Platform.OS === 'android' && prompt) {
      await notifications.setNotificationChannelAsync('food-buddies', {
        name: 'Invites and messages', importance: notifications.AndroidImportance.DEFAULT,
      });
    }
    let settings = await notifications.getPermissionsAsync();
    const allowed = (p: typeof settings) => p.granted
      || p.ios?.status === notifications.IosAuthorizationStatus.PROVISIONAL;
    if (!allowed(settings) && settings.canAskAgain && prompt) {
      settings = await notifications.requestPermissionsAsync();
    }
    if (Platform.OS === 'android' && allowed(settings)) {
      const channel = await notifications.getNotificationChannelAsync('food-buddies');
      if (channel?.importance === notifications.AndroidImportance.NONE) return false;
    }
    return allowed(settings);
  },
  async getToken() {
    const notifications = await import('expo-notifications');
    const result = await bounded(notifications.getExpoPushTokenAsync({ projectId }), 12000);
    return result.data;
  },
  async save(uid, installation, token) {
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    if (auth.currentUser?.uid !== uid) throw new Error('Account changed');
    const save = httpsCallable(getFunctions(app), 'setPhoneAlerts', { timeout: 10000 });
    await save({ uid, installation, token });
  },
});

export function usePhoneAlerts(uid?: string) {
  const [status, setStatus] = useState<AlertState>(available ? 'loading' : 'unavailable');
  const version = useRef(0);
  const editing = useRef(false);
  const change = useCallback(async (action: AlertAction) => {
    if (!available || !uid || (editing.current && action === 'refresh')) return;
    const request = ++version.current;
    editing.current = action !== 'refresh';
    const next = await update(uid, action).catch(() => 'error' as const);
    if (version.current === request) {
      editing.current = false;
      if (auth.currentUser?.uid === uid) setStatus(next);
    }
  }, [uid]);

  useEffect(() => {
    if (!available || !uid) return;
    setStatus('loading');
    void change('refresh');
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void change('refresh');
    });
    return () => { ++version.current; editing.current = false; listener.remove(); };
  }, [uid, change]);
  return { status, change };
}

export async function clearPhoneAlerts(uid: string) {
  if (!available) return;
  // Offline device cleanup must not keep someone signed in on a shared phone.
  await bounded(update(uid, 'disable'), 2500).catch(() => undefined);
}
