import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { colors } from '../theme/colors';
import { NearbyRestaurants } from './NearbyRestaurants';

type Venue = { name: string; latitude: number; longitude: number; venueId: string };
type Arrival = { venueId: string; status: 'nearby' | 'on_the_way'; updatedAt: Timestamp | null };

function distance(a: number, b: number, c: number, d: number) {
  const r = Math.PI / 180;
  const h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function LiveArrival({ chatId, uid, otherUid, otherName }: { chatId: string; uid: string; otherUid: string; otherName: string }) {
  const [venue, setVenue] = useState<Venue | null>(null);
  const [other, setOther] = useState<Arrival | null>(null);
  const [sharing, setSharing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const generation = useRef(0);
  const previousVenue = useRef<string | null>(null);
  const ownRef = doc(firestore, 'chats', chatId, 'arrival', uid);

  const stop = () => {
    generation.current += 1;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    setSharing(false);
    void deleteDoc(doc(firestore, 'chats', chatId, 'arrival', uid)).catch(() => undefined);
  };

  useEffect(() => {
    const unsubVenue = onSnapshot(doc(firestore, 'chats', chatId, 'meeting', 'current'), snap => {
      const next = snap.exists() ? snap.data() as Venue : null;
      if (previousVenue.current && previousVenue.current !== next?.venueId) stop();
      previousVenue.current = next?.venueId ?? null;
      setVenue(next);
    }, () => setError('Could not load the meeting place. Check your connection and Firestore rules.'));
    const unsubOther = onSnapshot(doc(firestore, 'chats', chatId, 'arrival', otherUid), snap => {
      setOther(snap.exists() ? snap.data() as Arrival : null);
    }, () => setError('Could not load arrival status. Check your connection and Firestore rules.'));
    const appState = AppState.addEventListener('change', state => { if (state === 'background') stop(); });
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => { unsubVenue(); unsubOther(); appState.remove(); clearInterval(timer); stop(); };
  }, [chatId, uid, otherUid]);

  const start = async () => {
    if (!venue) return;
    const run = ++generation.current;
    setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error('Allow location access to share your arrival status.');
      if (generation.current !== run) return;
      setSharing(true);
      let busy = false;
      const update = async () => {
        if (busy || generation.current !== run) return;
        busy = true;
        try {
          const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
          if (generation.current !== run) return;
          if (position.coords.accuracy != null && position.coords.accuracy > 150) {
            setError('GPS signal is weak. Waiting for a more accurate location.');
            return;
          }
          const meters = distance(position.coords.latitude, position.coords.longitude, venue.latitude, venue.longitude);
          await setDoc(ownRef, { venueId: venue.venueId, status: meters <= 150 ? 'nearby' : 'on_the_way', updatedAt: serverTimestamp() });
          if (generation.current !== run) { await deleteDoc(ownRef); return; }
          setError('');
        } catch {
          if (generation.current === run) { stop(); setError('Could not update arrival status. Check location, network and Firestore rules.'); }
        } finally { busy = false; }
      };
      void update();
      timerRef.current = setInterval(() => { void update(); }, 15000);
    } catch (e: any) {
      if (generation.current === run) { stop(); setError(e?.message || 'Could not start location sharing.'); }
    }
  };

  const fresh = !!other?.updatedAt && now - other.updatedAt.toMillis() < 60000 && other.venueId === venue?.venueId;
  const status = fresh ? (other?.status === 'nearby' ? 'Near the restaurant' : 'On the way') : 'Not sharing or not recently updated';

  return <View style={styles.card}>
    <Pressable onPress={() => setExpanded(!expanded)} accessibilityRole="button" accessibilityLabel="Meeting location and arrival status">
      <View style={styles.row}><View style={styles.titleWrap}><Text style={styles.title}>{venue?.name ?? 'Choose a meeting place'}</Text><Text style={styles.subtitle}>{otherName}: {status}</Text></View><Text style={styles.action}>{expanded ? 'Close' : 'Details'}</Text></View>
    </Pressable>
    {expanded ? <View>
      <Text style={styles.note}>Choose a restaurant together in chat. Share your arrival status only while this screen is open. Your precise position is not sent to the other user. Updates stop when the app goes to the background.</Text>
      <NearbyRestaurants buttonTitle={venue ? 'Change restaurant' : 'Choose restaurant'} onSelect={(name, place) => {
        stop();
        setError('');
        void setDoc(doc(firestore, 'chats', chatId, 'meeting', 'current'), { name: name.slice(0, 100), latitude: place.latitude, longitude: place.longitude, venueId: `${uid}-${Date.now()}-${Math.random().toString(36).slice(2)}` }).catch(() => setError('Could not save the restaurant. Check your connection and Firestore rules.'));
      }} />
      {venue ? <Pressable onPress={sharing ? stop : () => { void start(); }} style={styles.share}><Text style={styles.shareText}>{sharing ? 'Stop sharing' : 'Share my arrival status'}</Text></Pressable> : null}
      {sharing ? <Text style={styles.note}>Sharing while this chat is open. GPS and network accuracy can affect the result.</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderBottomWidth: 1, borderColor: colors.border, paddingHorizontal: 16, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center' }, titleWrap: { flex: 1 },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' }, subtitle: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  action: { color: colors.primary, fontWeight: '600', fontSize: 13 }, note: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  share: { backgroundColor: colors.primary, borderRadius: 12, alignItems: 'center', padding: 12, marginTop: 10 }, shareText: { color: '#fff', fontWeight: '700' },
  error: { color: colors.danger, fontSize: 12, marginTop: 10 },
});

