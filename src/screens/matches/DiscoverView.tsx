import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, ScrollView, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileAvatar } from '../../components/ProfilePhoto';
import { NearbyRestaurants } from '../../components/NearbyRestaurants';
import { colors } from '../../theme/colors';
import { specificFoods, type MatchCandidate } from '../../services/matchService';
import type { PublicUserProfile } from '../../types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BuddyRequestError, sendBuddyRequest } from '../../services/requestService';
import { Notice } from '../../components/Notice';
import { useConfirmAction } from '../../components/ConfirmAction';
import { BuddyActions, BuddySwipeCard } from './BuddySwipeCard';
import { updateUserProfile } from '../../services/userService';
import { buddyDeck, skipKey } from './buddyDeck';
import { useBuddySwipe } from './useBuddySwipe';

const filters = [
  { id: 'meals', label: 'Meal time', hint: 'Same meal time', includes: (m: MatchCandidate) => m.sharedMealTimes.length > 0 },
  { id: 'food', label: 'Food', hint: 'Same food preference', includes: (m: MatchCandidate) => m.sharedFoodPreferences.length > 0 },
  { id: 'spot', label: 'Same spot', hint: 'Same dining spot', includes: (m: MatchCandidate) => m.sameDiningLocation },
] as const;
type FilterId = typeof filters[number]['id'];
type Props = {
  profile: PublicUserProfile | null;
  incomplete: boolean;
  matches: MatchCandidate[];
  loading: boolean;
  refreshing: boolean;
  error: string;
  onRefresh: () => void;
  onRetry: () => void;
  onEdit: () => void;
  onChooseRestaurant: (name: string) => void;
  onChat: (chatId: string, buddy: PublicUserProfile) => void;
  onSelect: (match: MatchCandidate) => void;
  onRemoveCandidate: (uid: string) => void;
};

export function DiscoverView({ profile, incomplete, matches, loading, refreshing, error, onRefresh, onRetry, onEdit, onChooseRestaurant, onChat, onSelect, onRemoveCandidate }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const desktop = width >= 1000;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const top = insets.top + (desktop ? 24 : 6);
  const compact = height - top - (desktop ? 0 : 62 + Math.max(8, insets.bottom)) < 680;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardHeight = Math.max(196, Math.min(280, Math.round(height / 3)));
  const [active, setActive] = useState<FilterId[]>([]);
  const [passed, setPassed] = useState<{ key: string; ids: string[]; restored?: string }>();
  const [inviting, setInviting] = useState<string>();
  const sending = inviting !== undefined;
  const [feedback, setFeedback] = useState<{ message: string; tone: 'success' | 'error' | 'info' }>();
  const sendingRef = useRef(false);
  const uid = profile?.user_id;
  const storageKey = uid ? `buddy-skipped-v1:${uid}` : '';

  useEffect(() => {
    if (!storageKey) return;
    let active = true;
    void AsyncStorage.getItem(storageKey).then(raw => {
      const ids: unknown = raw ? JSON.parse(raw) : [];
      if (active) setPassed({ key: storageKey, ids: Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [] });
    }).catch(() => { if (active) setPassed({ key: storageKey, ids: [] }); });
    return () => { active = false; };
  }, [storageKey]);

  useEffect(() => {
    // Bound device storage without recycling cards during a long session.
    if (passed && passed.key === storageKey) {
      void AsyncStorage.setItem(storageKey, JSON.stringify(passed.ids.slice(-300))).catch(() => undefined);
    }
  }, [passed, storageKey]);

  const location = profile?.dining_location.trim();
  const available = filters.filter(filter => {
    if (filter.id === 'spot') return !!location;
    if (filter.id === 'food') return !!profile && specificFoods(profile).length > 0;
    return true;
  });
  const activeFilters = active.filter(id => available.some(filter => filter.id === id));
  const canBrowse = !incomplete && !error;
  const eligible = canBrowse ? matches.filter(match => available.every(filter => !activeFilters.includes(filter.id) || filter.includes(match))) : [];
  const skipped = passed?.key === storageKey ? passed.ids : [];
  const isLoading = loading || (!!storageKey && passed?.key !== storageKey);
  const { items, lastSkipped, skippedCount, review } = buddyDeck(eligible, skipped, passed?.restored);
  const current = items[0];
  const currentId = current?.profile.user_id ?? '';
  const swipe = useBuddySwipe({ uid: currentId, busy: sending, onSkip: skip, onInterest: expressInterest });

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [currentId]);

  useEffect(() => {
    if (!feedback || feedback.tone === 'error') return;
    const timer = setTimeout(() => setFeedback(undefined), 2600);
    return () => clearTimeout(timer);
  }, [feedback]);

  function skip() {
    if (!current || sendingRef.current) return;
    setFeedback(undefined);
    setPassed({ key: storageKey, ids: [...skipped, skipKey(current)] });
  }

  function undoSkip() {
    if (!lastSkipped || sendingRef.current) return;
    setPassed({ key: storageKey, ids: skipped.filter(id => id !== lastSkipped), restored: lastSkipped });
    setFeedback(undefined);
  }

  async function expressInterest(exit: Promise<void>) {
    if (!uid || !current || sendingRef.current) return false;
    sendingRef.current = true;
    if (current.previousChatId) {
      try {
        await exit;
        onRemoveCandidate(current.profile.user_id);
        onChat(current.previousChatId, current.profile);
        return true;
      } finally {
        sendingRef.current = false;
      }
    }
    setInviting(current.profile.display_name);
    setFeedback(undefined);
    // Only return the card if the student can retry the invite.
    try {
      await Promise.all([sendBuddyRequest(uid, current.profile.user_id), exit]);
      onRemoveCandidate(current.profile.user_id);
      setFeedback({ message: `Invite sent to ${current.profile.display_name}`, tone: 'success' });
      return true;
    } catch (error) {
      await exit;
      if (error instanceof BuddyRequestError) {
        onRemoveCandidate(current.profile.user_id);
        setFeedback({ message: error.message, tone: 'info' });
        return true;
      }
      setFeedback({ message: error instanceof Error ? error.message : 'Could not send the invite. Try again.', tone: 'error' });
      scroll.current?.scrollTo({ y: 0, animated: false });
      return false;
    } finally {
      sendingRef.current = false;
      setInviting(undefined);
    }
  }

  function changeFilters(ids: FilterId[]) {
    if (sendingRef.current) return;
    setActive(ids);
    setFeedback(undefined);
  }

  const empty = !isLoading && !current;
  return <GestureHandlerRootView style={[styles.screen, empty && styles.emptyScreen, { paddingTop: top }]}>
    <View style={[styles.panel, !empty && styles.cardPanel]}>
      <View style={[styles.heading, compact && styles.tightHeading]}>
        <Text accessibilityRole="header" style={[styles.title, width < 360 && styles.narrowTitle]}>Food buddies</Text>
        {profile ? <>
          <NearbyRestaurants autoLocate onSelect={onChooseRestaurant} renderTrigger={open => (
            <Pressable accessibilityRole="button" accessibilityLabel="Nearby restaurants" onPress={open}
              style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
              <Ionicons name="map-outline" size={22} color="#222531" />
            </Pressable>
          )} />
          {canBrowse ? <Pressable accessibilityRole="button" accessibilityLabel="Filter buddies" disabled={sending}
            accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen(open => !open)}
            style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
            <Ionicons name="options-outline" size={24} color={filtersOpen || activeFilters.length ? colors.primary : colors.text} />
            {activeFilters.length ? <View style={styles.dot} /> : null}
          </Pressable> : null}
          <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit dining preferences"
            style={({ pressed }) => [styles.account, pressed && styles.pressed]}>
            <ProfileAvatar uid={profile.user_id} name={profile.display_name} size={34} />
          </Pressable>
        </> : null}
      </View>
      {canBrowse && filtersOpen ? (
        <View style={styles.filterGroup} accessibilityLabel="Match filters">
          <Filter label="All" selected={!activeFilters.length} disabled={sending} onPress={() => changeFilters([])} />
          {available.map(filter => <Filter key={filter.id} label={filter.label} hint={filter.hint}
            selected={activeFilters.includes(filter.id)} disabled={sending} onPress={() => changeFilters(activeFilters.includes(filter.id)
              ? activeFilters.filter(id => id !== filter.id) : [...activeFilters, filter.id])} />)}
        </View>
      ) : null}
      <View style={styles.stage}>
        <ScrollView
          ref={scroll}
          directionalLockEnabled
          style={current && !isLoading && styles.cardScroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} enabled={!sending} />}
        >
          {feedback?.tone === 'error' ? <View style={styles.feedback}><Notice {...feedback} /></View> : null}
          {isLoading ? <ActivityIndicator accessibilityLabel="Loading matches" color={colors.primary} style={styles.loader} /> : null}
          {empty ?
            <EmptyDeck error={error} incomplete={incomplete} refreshing={refreshing}
              onEdit={onEdit} onRetry={onRetry} onRefresh={onRefresh}
              onClear={activeFilters.length ? () => changeFilters([]) : undefined}
              skippedCount={skippedCount} onUndo={undoSkip}
              onReview={() => setPassed({ key: storageKey, ids: review() })} /> : null}
          {profile ? <Rediscover key={profile.user_id} profile={profile} compact={!empty}
            visible={canBrowse && !isLoading && (empty || filtersOpen)} /> : null}
          {current && !isLoading ?
            <BuddySwipeCard candidate={current} next={items[1]} busy={sending} remaining={items.length}
              height={cardHeight} compact={cardHeight < 230} showCount={!sending && (!feedback || feedback.tone === 'error')}
              swipe={swipe} onProfile={() => onSelect(current)} /> : null}
          {sending || (feedback && feedback.tone !== 'error') ? <Animated.View pointerEvents="none"
            style={[styles.toast, !sending && { opacity: swipe.restingOpacity }]}>
            {sending ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Ionicons name={feedback?.tone === 'info' ? 'information-circle' : 'checkmark-circle'} color="#FFFFFF" size={18} />}
            <Text numberOfLines={2} accessibilityLiveRegion="polite" style={styles.sent}>
              {sending ? `Inviting ${inviting}…` : feedback?.message}
            </Text>
          </Animated.View> : null}
        </ScrollView>
        {current && !isLoading ? <BuddyActions returning={!!current.previousChatId} name={current.profile.display_name} busy={sending}
          compact={compact} swipe={swipe} onUndo={lastSkipped ? undoSkip : undefined} /> : null}
      </View>
    </View>
  </GestureHandlerRootView>;
}

function Rediscover({ profile, visible, compact }: { profile: PublicUserProfile; visible: boolean; compact: boolean }) {
  const { confirm, dialog } = useConfirmAction();
  const [published, setPublished] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  const next = Math.max(published, profile.discover_again_at ?? 0) + 86_400_000;
  const active = next > now;
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, next - Date.now()));
    return () => clearTimeout(timer);
  }, [active, next]);

  async function publish() {
    if (active || saving) return;
    setSaving(true);
    setError('');
    const at = Date.now();
    try {
      await updateUserProfile(profile.user_id, { discover_again_at: at });
      setPublished(at);
    } catch (e) {
      setError((e as { code?: string }).code === 'permission-denied'
        ? 'You can only refresh once every 24 hours. Try again later.'
        : 'Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  if (!visible) return null;
  const label = saving ? 'Updating…' : active ? 'Profile refreshed' : 'Show me again';
  const hint = error || (active
    ? 'Available again ' + new Date(next).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
    : 'Let others find you again in Discover.');
  return <View style={compact ? styles.compactVisibility : styles.visibility}>
    <Pressable accessibilityRole="button" disabled={active || saving} accessibilityState={{ disabled: active || saving, busy: saving }}
      onPress={() => confirm({
        title: 'Show your profile again?',
        message: 'Past dining buddies and people who skipped you can see you again when they refresh Discover. You can do this once every 24 hours.',
        confirmLabel: 'Show me again',
        onConfirm: publish,
      })}
      style={({ pressed }) => [styles.visibilityButton, pressed && styles.pressed]}>
      <View style={[!compact && styles.eye, active && !compact && styles.successIcon]}>
        {saving ? <ActivityIndicator color={colors.primary} /> :
          <Ionicons name={active ? 'checkmark-circle' : 'eye-outline'} size={compact ? 18 : 22} color={active ? colors.success : colors.primary} />}
      </View>
      <View accessibilityLiveRegion="polite" style={styles.visibilityCopy}>
        <Text style={styles.visibilityLabel}>{label}</Text>
        {!compact || active || error ? <Text style={[styles.visibilityHint, !!error && styles.error]}>{hint}</Text> : null}
      </View>
      {!active && !saving ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </Pressable>
    {dialog}
  </View>;
}

type EmptyDeckProps = Pick<Props, 'error' | 'incomplete' | 'refreshing' | 'onRetry' | 'onEdit' | 'onRefresh'> & {
  skippedCount: number;
  onUndo: () => void;
  onReview: () => void;
  onClear?: () => void;
};

function EmptyDeck({ error, incomplete, refreshing, onRetry, onEdit, onRefresh, skippedCount, onUndo, onReview, onClear }: EmptyDeckProps) {
  const { width, height } = useWindowDimensions();
  const artWidth = Math.min(244, height * 0.28, width * 0.72);
  const state: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; hint: string; action: string; onPress: () => void } = error ? {
    icon: 'refresh', title: 'Couldn’t load buddies', hint: 'Check your connection and try again.', action: 'Try again', onPress: onRetry,
  } : incomplete ? {
    icon: 'pencil-outline', title: 'What’s on your menu?', hint: 'Add your dining preferences to find a buddy.', action: 'Complete profile', onPress: onEdit,
  } : skippedCount ? {
    icon: 'arrow-undo-outline', title: 'You’re all caught up', action: 'Undo last skip', onPress: onUndo,
    hint: onClear ? 'You’ve seen everyone who fits your filters.' : 'Check back later for new food buddies.',
  } : onClear ? {
    icon: 'options-outline', title: 'No matches yet', hint: 'Try fewer filters to see more buddies.', action: 'Clear filters', onPress: onClear,
  } : {
    icon: 'refresh', title: 'No new buddies yet', hint: 'Check back before your next meal.', action: 'Refresh matches', onPress: onRefresh,
  };

  return <View style={styles.empty}>
    {error ? <Ionicons name="cloud-offline-outline" size={56} color={colors.textMuted} /> :
      <Image source={require('../../../assets/food-buddies.png')} accessible={false} resizeMode="contain"
        style={{ width: artWidth, height: artWidth / 1.5 }} />}
    <Text accessibilityRole="header" style={styles.emptyTitle}>{state.title}</Text>
    <Text style={styles.emptyHint}>{state.hint}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={state.action} onPress={state.onPress}
      disabled={refreshing} accessibilityState={{ disabled: refreshing, busy: refreshing }}
      style={({ pressed }) => [styles.primaryAction, pressed && styles.pressed]}>
      {refreshing ? <ActivityIndicator color={colors.card} /> : <Ionicons name={state.icon} size={19} color={colors.card} />}
      <Text style={styles.primaryLabel}>{refreshing ? 'Refreshing…' : state.action}</Text>
    </Pressable>
    {skippedCount > 1 ? <Pressable accessibilityRole="button" onPress={onReview}
      style={({ pressed }) => [styles.emptyAction, pressed && styles.pressed]}>
      <Text style={styles.emptyActionLabel}>Review skipped buddies ({skippedCount})</Text>
    </Pressable> : null}
    {skippedCount > 0 && onClear ? <Pressable accessibilityRole="button" onPress={onClear}
      style={({ pressed }) => [styles.emptyAction, pressed && styles.pressed]}>
      <Text style={styles.emptyActionLabel}>Clear filters</Text>
    </Pressable> : null}
  </View>;
}

function Filter({ label, hint, selected, disabled, onPress }: { label: string; hint?: string; selected: boolean; disabled: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={hint ?? label} accessibilityState={{ selected, disabled }}
    style={({ pressed }) => [styles.filter, pressed && styles.pressed]}>
    <Text style={[styles.filterLabel, selected && styles.filterLabelActive]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F8FA' },
  emptyScreen: { backgroundColor: colors.card },
  panel: { flex: 1 },
  cardPanel: { maxHeight: 770 },
  visibility: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingTop: 14, paddingHorizontal: 4 },
  compactVisibility: { marginBottom: 12, paddingHorizontal: 8 },
  visibilityButton: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44 },
  eye: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  successIcon: { backgroundColor: colors.secondarySoft },
  visibilityCopy: { flex: 1, gap: 3 },
  visibilityLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  visibilityHint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  error: { color: colors.danger },
  stage: { flex: 1, justifyContent: 'center' },
  cardScroll: { flexGrow: 0 },
  content: { flexGrow: 1, width: '100%', maxWidth: 496, alignSelf: 'center', paddingHorizontal: 16,
    paddingTop: 12, paddingBottom: 18 },
  heading: { width: '100%', maxWidth: 496, alignSelf: 'center', paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  tightHeading: { minHeight: 44 },
  title: { flex: 1, fontSize: 25, fontWeight: '700', letterSpacing: -0.7, color: colors.text },
  narrowTitle: { fontSize: 21, letterSpacing: -0.55 },
  shortcut: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 7, right: 7, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  account: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  filterGroup: { width: '100%', maxWidth: 496, alignSelf: 'center', paddingHorizontal: 16,
    flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, marginTop: 4 },
  filter: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  filterLabel: { overflow: 'hidden', paddingHorizontal: 11, paddingVertical: 8, borderRadius: 18,
    backgroundColor: '#EAECF1', fontSize: 13, fontWeight: '600', color: '#505566' },
  filterLabelActive: { backgroundColor: colors.text, color: colors.card },
  toast: { position: 'absolute', top: 26, flexDirection: 'row', gap: 6, alignSelf: 'center', alignItems: 'center',
    maxWidth: '86%', paddingHorizontal: 14, paddingVertical: 9, backgroundColor: '#202430EF', borderRadius: 20, elevation: 8 },
  sent: { color: '#FFFFFF', fontWeight: '600', fontSize: 13, flexShrink: 1 },
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 24, paddingBottom: 36 },
  emptyTitle: { textAlign: 'center', fontSize: 26, fontWeight: '700', color: colors.text, marginTop: 26, letterSpacing: -0.8 },
  emptyHint: { fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: 'center', marginTop: 8 },
  primaryAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 16,
    minWidth: 208, maxWidth: '100%', paddingHorizontal: 24, paddingVertical: 12, minHeight: 52, marginTop: 26,
    marginBottom: 6, backgroundColor: colors.primary },
  primaryLabel: { fontSize: 16, fontWeight: '600', color: colors.card, textAlign: 'center', flexShrink: 1 },
  emptyAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  emptyActionLabel: { color: colors.primaryDark, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  feedback: { alignSelf: 'center', width: '100%', maxWidth: 490, marginBottom: 8 },
  loader: { marginTop: 26 },
  pressed: { opacity: 0.73 },
});
