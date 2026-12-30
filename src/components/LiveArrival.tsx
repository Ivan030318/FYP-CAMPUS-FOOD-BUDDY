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
import { checkMealReplacement, confirmMealFinished, watchMealResult, WAIT_FOR_MEAL, type MealResult } from '../services/diningService';
import { RateMeal } from './RateMeal';
import { useConfirmAction } from './ConfirmAction';

type PlanChange = { type: 'propose'; places: Restaurant[] } | { type: 'decide'; index: number | null };
type Arrival = { venueId: string; status: ArrivalStatus; observedAt: number; updatedAt: number };
type VisibleStatus = ReturnType<typeof getBuddyArrival> | 'checking';

const arrivalRef = (chatId: string, venueId: string, uid: string) => doc(firestore, 'chats', chatId, 'meetingArrivals', venueId, 'participants', uid);

const labels: Record<VisibleStatus, string> = {
  nearby: 'Nearby',
  away: 'Not nearby',
  uncertain: 'Can’t tell yet',
  unavailable: 'Can’t tell yet',
  not_sharing: 'Not sharing',
  checking: 'Checking…',
};

export function LiveArrival({ onDiscover, chatId, uid, otherUid, otherName }: { onDiscover: () => void; chatId: string; uid: string; otherUid: string; otherName: string }) {
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [planReady, setPlanReady] = useState(false);
  const [buddy, setBuddy] = useState<{ planId: string; connected: boolean; arrival: Arrival | null } | null>(null);
  const [ownArrival, setOwnArrival] = useState<Arrival | null>(null);
  const [sharing, setSharing] = useState<'off' | 'starting' | 'live'>('off');
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [planError, setPlanError] = useState('');
  const [actionError, setActionError] = useState('');
  const [choice, setChoice] = useState<{ venueId: string; index: number } | null>(null);
  const [now, setNow] = useState(Date.now);
  const [outcome, setOutcome] = useState<{ id: string; meal: MealResult | null; error?: boolean }>();
  const [finishing, setFinishing] = useState(false);
  const { confirm, dialog } = useConfirmAction();
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const submitted = useRef<string | null>(null);
  const activePlan = useRef<string | null>(null);
  const savingRef = useRef(false);
  const confirmedId = plan?.restaurant ? plan.venueId : null;
  const currentOutcome = outcome?.id === confirmedId ? outcome : undefined;
  const completed = currentOutcome?.meal?.completed_at ? currentOutcome.meal : null;
  const iFinished = !!currentOutcome?.meal?.finished_by.includes(uid);
  const awaitingFinish = !!currentOutcome?.meal && !completed;
  const canPropose = !confirmedId || (!!currentOutcome && !currentOutcome.error && !awaitingFinish);

  const stop = useCallback((render = true) => {
    generation.current += 1;
    activePlan.current = null;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (render) {
      setSharing('off');
      setOwnArrival(null);
    }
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
    return watchMealResult(firestore, confirmedId, meal => setOutcome({ id: confirmedId, meal }),
      () => setOutcome({ id: confirmedId, meal: null, error: true }));
  }, [confirmedId]);

  useEffect(() => { if (iFinished) stop(); }, [iFinished, stop]);

  useEffect(() => {
    if (!confirmedId || completed?.id) return;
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
  }, [chatId, confirmedId, otherUid, completed?.id]);

  function finishMeal() {
    if (!confirmedId || finishing || !planReady) return;
    confirm({ title: 'Mark this meal finished?', message: 'It counts once both of you confirm.', confirmLabel: 'Mark finished', onConfirm: () => {
      setFinishing(true);
      setActionError('');
      void confirmMealFinished(firestore, chatId, confirmedId, uid).catch(error => {
        setActionError(error instanceof Error && error.message === 'This restaurant is no longer confirmed.'
          ? error.message : 'Could not confirm the meal. Check your connection and try again.');
      }).finally(() => setFinishing(false));
    } });
  }

  async function changePlan(change: PlanChange) {
    if (!planReady || savingRef.current || finishing) return;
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
          if (current?.status === 'confirmed') {
            await checkMealReplacement(firestore, transaction, current.venueId);
          }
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
      setExpanded(false);
    } catch (error) {
      if (error instanceof Error && (error.message === WAIT_FOR_MEAL || error.message.startsWith('The meal plan changed') || error.message.startsWith('Choose at least'))) {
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
          const status = classifyArrival(restaurant, sample.coords);
          submitted.current = confirmedId;
          await setDoc(arrivalRef(chatId, confirmedId, uid), {
            venueId: confirmedId,
            status,
            observedAt: Timestamp.fromMillis(sample.timestamp),
            updatedAt: serverTimestamp(),
          });
          if (generation.current === run) {
            setOwnArrival({ venueId: confirmedId, status, observedAt: sample.timestamp, updatedAt: Date.now() });
            setNow(Date.now());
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
  const matchingBuddy = buddy?.planId === confirmedId ? buddy : null;
  const buddyStatus: VisibleStatus = confirmedId && matchingBuddy
    ? getBuddyArrival(confirmedId, matchingBuddy.arrival, planReady && matchingBuddy.connected, now)
    : planReady ? 'checking' : 'unavailable';
  const myStatus: VisibleStatus = sharing === 'starting' ? 'checking'
    : sharing === 'live' && confirmedId ? getBuddyArrival(confirmedId, ownArrival, planReady, now) : 'not_sharing';
  const subtitle = completed ? 'Meal completed' : confirmedId ? null : awaitingMe ? `From ${otherName}` : pending ? `Waiting for ${otherName} to confirm` :
    plan?.status === 'declined' ? 'Proposal declined' : 'Meal plan';
  const title = plan?.restaurant?.name ?? (pending ? (plan.options.length === 1 ? plan.options[0].name : `${plan.options.length} restaurant options`) : 'Choose a restaurant');
  const shownError = planError || (completed && actionError === WAIT_FOR_MEAL ? '' : actionError);
  const hasDetails = pending || !!confirmedId;
  const showChooser = !hasDetails || expanded;

  return <View style={styles.card}>
    <View style={styles.row}>
      <View style={styles.pin}>
        <Ionicons name={confirmedId ? 'location' : 'restaurant-outline'} size={19} color={colors.primaryDark} />
      </View>
      <View style={styles.titleWrap}>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        <Text accessibilityLabel={confirmedId ? `Agreed restaurant: ${title}` : undefined} style={styles.title} numberOfLines={2}>{title}</Text>
      </View>
      {hasDetails ? <Pressable onPress={() => setExpanded(value => !value)} accessibilityRole="button"
        accessibilityLabel={confirmedId ? (expanded ? 'Hide plan details' : 'Plan details') : undefined}
        accessibilityState={{ expanded }} style={({ pressed }) => [styles.quick, awaitingMe && !expanded && styles.quickPrimary, pressed && styles.pressed]}>
        <Text style={[styles.quickText, awaitingMe && !expanded && styles.quickTextPrimary]}>{expanded ? 'Hide' : completed && !completed.scores[uid] ? 'Rate buddy' : confirmedId ? 'Details' : awaitingMe ? 'Review' : 'View options'}</Text>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={awaitingMe && !expanded ? colors.card : colors.primaryDark} />
      </Pressable> : null}
    </View>
    {confirmedId && !completed && !iFinished ? <View style={styles.arrival}>
      <View style={styles.summary}><ArrivalLine name={otherName} status={buddyStatus} /></View>
      <Button title={sharing === 'live' ? 'Stop sharing' : sharing === 'starting' ? 'Cancel check' : 'Share arrival'}
        accessibilityLabel={sharing === 'live' ? 'Stop sharing' : sharing === 'starting' ? 'Cancel location check' : 'Share my arrival status'}
        accessibilityHint={sharing === 'off' ? 'Shares only whether you’re near the restaurant, not your exact location.' : undefined}
        variant={sharing === 'off' ? 'primary' : 'quiet'}
        onPress={sharing === 'off' ? () => { void start(); } : () => { stop(); setActionError(''); }}
        disabled={sharing === 'off' && (!planReady || saving)} style={styles.share} />
    </View> : null}
    {confirmedId && !completed && currentOutcome && !currentOutcome.error ? <View style={styles.finishRow}>
      {iFinished ? <Text style={styles.note}>Waiting for {otherName} to confirm.</Text> :
        <Button title={currentOutcome.meal ? 'Confirm you finished' : 'Mark meal finished'} onPress={finishMeal}
          variant="quiet" loading={finishing} disabled={!planReady || saving} style={styles.finishButton} />}
    </View> : null}
    {completed ? <Button title="Find a new buddy" onPress={onDiscover} variant="quiet" style={styles.finishButton} /> : null}
    {showChooser ? <View style={styles.details}>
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
      {confirmedId && !completed && !iFinished ? <View style={styles.info}>
        <ArrivalLine name="You" status={myStatus} />
        <Text style={styles.note}>Only arrival status is shared, not your exact location. Sharing stops when you leave this chat.</Text>
        {buddyStatus === 'uncertain' || myStatus === 'uncertain'
          ? <Text style={styles.note}>The location reading isn’t precise enough to tell if someone is nearby.</Text>
          : <Text style={styles.note}>Nearby means within {ARRIVAL_RADIUS_METERS} m of the restaurant.</Text>}
      </View> : null}
      {currentOutcome?.error ? <Text style={styles.note}>Meal confirmations are unavailable. Check that the latest Firestore rules are published.</Text> : null}
      {completed ? <RateMeal key={completed.id} meal={completed} uid={uid} buddyName={otherName} /> : null}
      {awaitingFinish ? <Text style={styles.note}>{WAIT_FOR_MEAL}</Text> : null}
      {planReady && canPropose && !saving && !finishing ? <NearbyRestaurants key={`${plan?.venueId ?? 'new'}:${plan?.status ?? ''}`}
        pair={{ uid, otherUid }} autoLocate renderTrigger={open => <Button title={completed ? 'Plan another meal' : hasDetails ? 'Suggest different restaurants' : 'Suggest restaurants'}
          variant="outline" style={styles.suggest} onPress={open} />}
        onSelectMany={places => { void changePlan({ type: 'propose', places }); }} /> : null}
      {saving ? <Text accessibilityLiveRegion="polite" style={styles.note}>Saving meal plan…</Text>
        : !planReady && !planError ? <Text style={styles.note}>Connecting to the meal plan…</Text> : null}
    </View> : null}
    {shownError ? <Text accessibilityRole="alert" style={styles.error}>{shownError}</Text> : null}
    {dialog}
  </View>;
}

function ArrivalLine({ name, status }: { name: string; status: VisibleStatus }) {
  const positive = status === 'nearby';
  const warning = status === 'uncertain' || status === 'unavailable';
  return <View style={styles.personStatus}>
    <View style={[styles.dot, positive && styles.near, warning && styles.caution]} />
    <Text accessibilityLabel={`${name}: ${labels[status]}`} accessibilityLiveRegion="polite" style={styles.status}>
      <Text style={styles.personName}>{name}: </Text>
      <Text style={[positive && styles.confirmedText, warning && styles.warningText]}>{labels[status]}</Text>
    </Text>
  </View>;
}

const styles = StyleSheet.create({
  finishRow: { alignItems: 'flex-start', paddingTop: 3 },
  finishButton: { minHeight: 44, paddingVertical: 7, paddingHorizontal: 4 },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, marginHorizontal: 14, marginTop: 10, borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 10 }, titleWrap: { flex: 1, minWidth: 0 },
  pin: { width: 35, height: 35, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  confirmedText: { color: colors.success },
  title: { color: colors.text, fontSize: 16, fontWeight: '800', letterSpacing: -0.25 }, subtitle: { color: colors.textMuted, fontSize: 11, fontWeight: '700', marginBottom: 2 },
  quick: { minHeight: 44, borderRadius: 9, paddingHorizontal: 8, gap: 3, alignItems: 'center', flexDirection: 'row' },
  quickPrimary: { backgroundColor: colors.primary },
  quickText: { color: colors.primaryDark, fontSize: 12, fontWeight: '800' },
  quickTextPrimary: { color: colors.card },
  arrival: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    marginHorizontal: 11, paddingVertical: 5, borderTopWidth: 1, borderColor: colors.border },
  summary: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
  personStatus: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textMuted },
  near: { backgroundColor: colors.success },
  caution: { backgroundColor: colors.warning },
  personName: { color: colors.text, fontWeight: '700' },
  status: { flexShrink: 1, color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  warningText: { color: colors.warning },
  details: { marginHorizontal: 12, paddingBottom: 12, borderTopWidth: 1, borderColor: colors.border },
  info: { paddingTop: 10 },
  options: { paddingTop: 10, gap: 6 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  optionSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  optionName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
  confirmGroup: { paddingTop: 10, gap: 8 },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  share: { minHeight: 44, paddingVertical: 7, paddingHorizontal: 11 },
  suggest: { alignSelf: 'flex-start', minHeight: 44, paddingVertical: 8, marginTop: 8 },
  pressed: { opacity: 0.68 },
  error: { color: colors.danger, fontSize: 12, paddingHorizontal: 12, paddingBottom: 10 },
});

