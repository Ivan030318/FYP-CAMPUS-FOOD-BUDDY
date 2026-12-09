import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { collection, deleteDoc, doc, onSnapshot, runTransaction, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { Ionicons } from '@expo/vector-icons';
import { firestore } from '../config/firebase';
import { ARRIVAL_FRESH_MS, ARRIVAL_RADIUS_METERS, ARRIVAL_REFRESH_MS, MAX_CLOCK_AHEAD_MS, classifyArrival, getBuddyArrival, type ArrivalStatus } from '../services/arrivalStatus';
import { mealDecision, readMealPlan, restaurantKey, restaurantOptions, type MealPlan, type Restaurant } from '../services/mealPlan';
import { colors } from '../theme/colors';
import { Button } from './Button';
import { NearbyRestaurants } from './NearbyRestaurants';

type PlanChange = { type: 'propose'; places: Restaurant[] } | { type: 'decide'; index: number | null };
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
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [planReady, setPlanReady] = useState(false);
  const [buddy, setBuddy] = useState<{ planId: string; connected: boolean; arrival: Arrival | null } | null>(null);
  const [sharing, setSharing] = useState<'off' | 'starting' | 'live'>('off');
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [planError, setPlanError] = useState('');
  const [actionError, setActionError] = useState('');
  const [choice, setChoice] = useState<{ venueId: string; index: number } | null>(null);
  const [now, setNow] = useState(Date.now);
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const submitted = useRef<string | null>(null);
  const activePlan = useRef<string | null>(null);
  const savingRef = useRef(false);
  const confirmedId = plan?.restaurant ? plan.venueId : null;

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
      const next = readMealPlan(snap.data());
      if (activePlan.current && (!next?.restaurant || next.venueId !== activePlan.current || snap.metadata.fromCache)) stop();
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

  async function changePlan(change: PlanChange) {
    if (!planReady || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setActionError('');
    const ref = doc(firestore, 'chats', chatId, 'meeting', 'current');
    try {
      await runTransaction(firestore, async transaction => {
        const current = readMealPlan((await transaction.get(ref)).data());
        if (current?.venueId !== plan?.venueId || current?.status !== plan?.status) {
          throw new Error('The meal plan changed. Check the latest options.');
        }
        if (change.type === 'decide') {
          const decision = current?.proposedBy === otherUid ? mealDecision(current, uid, change.index) : null;
          if (!decision) throw new Error('The meal plan changed. Check the latest options.');
          transaction.update(ref, { ...decision, decidedAt: serverTimestamp() });
        } else {
          const options = restaurantOptions(change.places);
          if (options.length === 0) throw new Error('Choose at least one restaurant.');
          transaction.set(ref, {
            // Keep the original single-restaurant format readable by earlier app versions.
            ...(options.length === 1 ? options[0] : { options }),
            venueId: doc(collection(firestore, 'chats', chatId, 'meeting')).id,
            proposedBy: uid, status: 'pending', proposedAt: serverTimestamp(),
          });
        }
      });
    } catch (error) {
      if (error instanceof Error && (error.message.startsWith('The meal plan changed') || error.message.startsWith('Choose at least'))) {
        setActionError(error.message);
      } else if ((error as { code?: string } | null)?.code === 'permission-denied') {
        setActionError('Could not save the meal plan. Check that the latest Firestore rules are published.');
      } else {
        setActionError('Could not update the meal plan. Check your connection and try again.');
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function start() {
    const restaurant = plan?.restaurant;
    if (!restaurant || !confirmedId || !planReady || activePlan.current) return;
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
            status: classifyArrival(restaurant, sample.coords),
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
  const selectedIndex = plan?.options.length === 1 ? 0 : choice?.venueId === plan?.venueId ? choice?.index : undefined;
  const liveStatus = confirmedId
    ? getBuddyArrival(confirmedId, buddy?.planId === confirmedId ? buddy.arrival : null, planReady && buddy?.planId === confirmedId && buddy.connected, now)
    : null;
  const subtitle = confirmedId ? 'Confirmed restaurant' : awaitingMe ? 'Choose a restaurant to confirm' : pending ? 'Waiting for confirmation' :
    plan?.status === 'declined' ? 'Proposal declined' : 'Meal plan';
  const title = plan?.restaurant?.name ?? (plan ? (plan.options.length === 1 ? plan.options[0].name : `${plan.options.length} restaurant options`) : 'Suggest a place to eat');
  const shownError = planError || actionError;

  return <View style={styles.card}>
    <Pressable onPress={() => setExpanded(value => !value)} style={styles.row} accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel="Meal plan and arrival status">
      <View style={styles.pin}><Ionicons name="location-outline" size={20} color={colors.primary} /></View>
      <View style={styles.titleWrap}>
        <Text style={styles.subtitle}>{subtitle}</Text>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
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
      {pending ? <View style={styles.options}>
        {plan.options.map((option, index) => awaitingMe ? <Pressable key={restaurantKey(option)} accessibilityRole="radio"
          accessibilityState={{ checked: selectedIndex === index, disabled: saving || !planReady }} disabled={saving || !planReady}
          onPress={() => setChoice({ venueId: plan.venueId, index })} style={[styles.option, selectedIndex === index && styles.optionSelected]}>
          <Ionicons name={selectedIndex === index ? 'radio-button-on' : 'radio-button-off'} size={18} color={colors.primary} />
          <Text style={styles.optionName}>{option.name}</Text>
        </Pressable> : <View key={restaurantKey(option)} style={styles.option}>
          <Ionicons name="restaurant-outline" size={17} color={colors.textMuted} /><Text style={styles.optionName}>{option.name}</Text>
        </View>)}
      </View> : null}
      {awaitingMe ? <View style={styles.confirmGroup}>
        <Button title="Confirm restaurant" onPress={() => { if (selectedIndex !== undefined) void changePlan({ type: 'decide', index: selectedIndex }); }}
          loading={saving} disabled={!planReady || selectedIndex === undefined} />
        <Button title="Decline" variant="outline" onPress={() => { void changePlan({ type: 'decide', index: null }); }} disabled={saving || !planReady} />
      </View> : null}
      {planReady && !saving ? <NearbyRestaurants key={`${plan?.venueId ?? 'new'}:${plan?.status ?? ''}`}
        autoLocate buttonTitle={plan ? 'Suggest different restaurants' : 'Suggest restaurants'}
        onSelectMany={places => { void changePlan({ type: 'propose', places }); }} /> : null}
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
  options: { paddingTop: 10, gap: 6 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  optionSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  optionName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
  confirmGroup: { paddingTop: 10, gap: 8 },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  share: { marginTop: 10 },
  link: { paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  error: { color: colors.danger, fontSize: 12, paddingHorizontal: 12, paddingBottom: 10 },
});

