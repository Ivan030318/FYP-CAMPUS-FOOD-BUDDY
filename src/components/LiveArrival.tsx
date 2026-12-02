import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { collection, deleteDoc, doc, onSnapshot, runTransaction, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { Ionicons } from '@expo/vector-icons';
import { firestore } from '../config/firebase';
import { ARRIVAL_FRESH_MS, ARRIVAL_RADIUS_METERS, ARRIVAL_REFRESH_MS, MAX_CLOCK_AHEAD_MS, classifyArrival, getBuddyArrival, type ArrivalStatus } from '../services/arrivalStatus';
import { colors } from '../theme/colors';
import { Button } from './Button';
import { NearbyRestaurants } from './NearbyRestaurants';

type Restaurant = { name: string; latitude: number; longitude: number };
type Plan = Restaurant & { venueId: string; status?: 'pending' | 'confirmed' | 'declined'; proposedBy?: string };
type Arrival = { venueId: string; status: ArrivalStatus; observedAt: number; updatedAt: number };

const arrivalRef = (chatId: string, venueId: string, uid: string) => doc(firestore, 'chats', chatId, 'meetingArrivals', venueId, 'participants', uid);

const labels = {
  nearby: 'Near the restaurant',
  away: 'Not near the restaurant yet',
  uncertain: 'Location not accurate enough',
  unavailable: 'Live status unavailable',
  not_sharing: 'Not sharing arrival status',
};

export function LiveArrival({ chatId, uid, otherUid, otherName }: { chatId: string; uid: string; otherUid: string; otherName: string }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [planReady, setPlanReady] = useState(false);
  const [buddy, setBuddy] = useState<{ planId: string; connected: boolean; arrival: Arrival | null } | null>(null);
  const [sharing, setSharing] = useState<'off' | 'starting' | 'live'>('off');
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [planError, setPlanError] = useState('');
  const [actionError, setActionError] = useState('');
  const [now, setNow] = useState(Date.now);
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const submitted = useRef<string | null>(null);
  const activePlan = useRef<string | null>(null);
  const savingRef = useRef(false);
  const confirmedId = plan?.status === 'confirmed' ? plan.venueId : null;

  const stop = useCallback((render = true) => {
    generation.current += 1;
    activePlan.current = null;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (render) setSharing('off');
    if (submitted.current) {
      const venueId = submitted.current;
      submitted.current = null;
      // Queued after any local status write; do not delete again when that write resolves.
      void deleteDoc(arrivalRef(chatId, venueId, uid)).catch(() => undefined);
    }
  }, [chatId, uid]);

  useEffect(() => {
    const unsub = onSnapshot(doc(firestore, 'chats', chatId, 'meeting', 'current'), { includeMetadataChanges: true }, snap => {
      const next = snap.exists() ? snap.data() as Plan : null;
      if (activePlan.current && (next?.status !== 'confirmed' || next.venueId !== activePlan.current || snap.metadata.fromCache)) stop();
      setPlan(next);
      setPlanReady(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites);
      setPlanError('');
    }, () => {
      stop();
      setPlanReady(false);
      setPlanError('Could not load the meal plan. Check your connection or app setup.');
    });
    const appState = AppState.addEventListener('change', state => { if (state === 'background') stop(); });
    return () => { unsub(); appState.remove(); stop(false); };
  }, [chatId, stop]);

  useEffect(() => {
    if (!confirmedId) return;
    const expire = setInterval(() => setNow(Date.now()), 1000);
    const unsub = onSnapshot(arrivalRef(chatId, confirmedId, otherUid), { includeMetadataChanges: true }, snap => {
      const data = snap.data();
      const valid = data && typeof data.venueId === 'string'
        && (data.status === 'nearby' || data.status === 'away' || data.status === 'uncertain')
        && data.observedAt instanceof Timestamp && data.updatedAt instanceof Timestamp;
      setBuddy({
        planId: confirmedId, connected: !snap.metadata.fromCache,
        arrival: valid ? { venueId: data.venueId, status: data.status, observedAt: data.observedAt.toMillis(), updatedAt: data.updatedAt.toMillis() } : null,
      });
      setNow(Date.now());
    }, () => setBuddy({ planId: confirmedId, connected: false, arrival: null }));
    return () => { unsub(); clearInterval(expire); };
  }, [chatId, confirmedId, otherUid]);

  async function changePlan(change: Restaurant | 'confirmed' | 'declined') {
    if (!planReady || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setActionError('');
    const ref = doc(firestore, 'chats', chatId, 'meeting', 'current');
    try {
      await runTransaction(firestore, async transaction => {
        const current = (await transaction.get(ref)).data() as Plan | undefined;
        if (current?.venueId !== plan?.venueId) throw new Error('The restaurant changed. Check the latest meal plan.');
        if (typeof change === 'string') {
          if (current?.status !== 'pending' || current.proposedBy !== otherUid) throw new Error('This proposal is no longer waiting for your response.');
          transaction.update(ref, { status: change, decidedAt: serverTimestamp() });
        } else {
          transaction.set(ref, {
            name: change.name.slice(0, 100), latitude: change.latitude, longitude: change.longitude,
            venueId: doc(collection(firestore, 'chats', chatId, 'meeting')).id,
            proposedBy: uid, status: 'pending', proposedAt: serverTimestamp(),
          });
        }
      });
    } catch (error) {
      setActionError(error instanceof Error && error.message.startsWith('The restaurant changed')
        ? error.message : 'Could not update the meal plan. Check your connection and try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function start() {
    if (!plan || !confirmedId || !planReady || activePlan.current) return;
    const run = ++generation.current;
    activePlan.current = confirmedId;
    setSharing('starting');
    setActionError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (generation.current !== run) return;
      if (!permission.granted) {
        stop();
        setActionError('Allow location access to share your arrival status.');
        return;
      }
      let busy = false;
      const update = async () => {
        if (busy || generation.current !== run) return;
        busy = true;
        try {
          const sample = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
          if (generation.current !== run) return;
          const age = Date.now() - sample.timestamp;
          if (!Number.isFinite(age) || age >= ARRIVAL_FRESH_MS - 5_000 || age < -MAX_CLOCK_AHEAD_MS) {
            setActionError('Waiting for a recent GPS reading.');
            return;
          }
          submitted.current = confirmedId;
          await setDoc(arrivalRef(chatId, confirmedId, uid), {
            venueId: confirmedId,
            status: classifyArrival(plan, sample.coords),
            observedAt: Timestamp.fromMillis(sample.timestamp),
            updatedAt: serverTimestamp(),
          });
          if (generation.current === run) {
            setActionError('');
            setSharing('live');
          }
        } catch {
          if (generation.current === run) {
            stop();
            setActionError('Could not share arrival status. Check location and internet access, then try again.');
          }
        } finally { busy = false; }
      };
      void update();
      timer.current = setInterval(() => { void update(); }, ARRIVAL_REFRESH_MS);
    } catch {
      if (generation.current === run) {
        stop();
        setActionError('Location is unavailable on this device.');
      }
    }
  }

  const pending = plan?.status === 'pending';
  const awaitingMe = pending && plan.proposedBy === otherUid;
  const liveStatus = confirmedId
    ? getBuddyArrival(confirmedId, buddy?.planId === confirmedId ? buddy.arrival : null, planReady && buddy?.planId === confirmedId && buddy.connected, now)
    : null;
  const subtitle = confirmedId ? 'Confirmed restaurant' : awaitingMe ? 'Restaurant proposed · review' : pending ? 'Waiting for confirmation' :
    plan?.status === 'declined' ? 'Restaurant declined' : 'Meal plan';
  const shownError = planError || actionError;

  return <View style={styles.card}>
    <Pressable onPress={() => setExpanded(value => !value)} style={styles.row} accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel="Meal plan and arrival status">
      <View style={styles.pin}><Ionicons name="location-outline" size={20} color={colors.primary} /></View>
      <View style={styles.titleWrap}>
        <Text style={styles.subtitle}>{subtitle}</Text>
        <Text style={styles.title} numberOfLines={2}>{plan?.name ?? 'Choose a restaurant'}</Text>
      </View>
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={17} color={colors.textMuted} />
    </Pressable>
    {liveStatus ? <View style={styles.statusRow}>
      <View style={[styles.dot, liveStatus === 'nearby' && styles.dotLive]} />
      <Text accessibilityLiveRegion="polite" style={styles.status}>{otherName}: {labels[liveStatus]}</Text>
    </View> : null}
    {confirmedId && sharing === 'off' && !expanded ? <Pressable onPress={() => setExpanded(true)} accessibilityRole="button" style={styles.link}>
      <Text style={styles.linkText}>Share my arrival status</Text>
    </Pressable> : null}
    {sharing !== 'off' && !expanded ? <Pressable onPress={() => stop()} accessibilityRole="button" style={styles.link}>
      <Text style={styles.linkText}>{sharing === 'starting' ? 'Cancel location check' : 'Stop sharing arrival status'}</Text>
    </Pressable> : null}
    {expanded ? <View style={styles.details}>
      {awaitingMe ? <View style={styles.confirmGroup}>
        <Button title="Confirm restaurant" onPress={() => { void changePlan('confirmed'); }} loading={saving} disabled={!planReady} />
        <Button title="Decline" variant="outline" onPress={() => { void changePlan('declined'); }} disabled={saving || !planReady} />
      </View> : null}
      {planReady && !saving ? <NearbyRestaurants buttonTitle={plan ? 'Suggest another restaurant' : 'Suggest a restaurant'} onSelect={(name, place) => { void changePlan({ name, latitude: place.latitude, longitude: place.longitude }); }} /> : null}
      {confirmedId ? <>
        <Button title={sharing === 'live' ? 'Stop sharing' : sharing === 'starting' ? 'Cancel location check' : 'Share my arrival status'}
          onPress={sharing === 'off' ? () => { void start(); } : () => stop()} disabled={sharing === 'off' && (!planReady || saving)} style={styles.share} />
        <Text style={styles.note}>Your buddy sees whether you’re within {ARRIVAL_RADIUS_METERS} m, not your location. Sharing stops when you leave this chat.</Text>
      </> : null}
      {!planReady && !planError ? <Text style={styles.note}>Connecting to the meal plan…</Text> : null}
    </View> : null}
    {shownError ? <Text accessibilityRole="alert" style={styles.error}>{shownError}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, marginHorizontal: 16, marginTop: 12, borderRadius: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }, titleWrap: { flex: 1, minWidth: 0 },
  pin: { width: 36, height: 36, borderRadius: 9, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' }, subtitle: { color: colors.textMuted, fontSize: 11, fontWeight: '700', marginBottom: 4 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingBottom: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.textMuted }, dotLive: { backgroundColor: colors.success },
  status: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '600' },
  details: { marginHorizontal: 12, paddingBottom: 12, borderTopWidth: 1, borderColor: colors.border },
  confirmGroup: { paddingTop: 10, gap: 8 },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  share: { marginTop: 10 },
  link: { paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  error: { color: colors.danger, fontSize: 12, paddingHorizontal: 12, paddingBottom: 10 },
});

