import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, ScrollView, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileAvatar } from '../../components/ProfilePhoto';
import { NearbyRestaurants } from '../../components/NearbyRestaurants';
import { colors } from '../../theme/colors';
import { specificFoods, type MatchCandidate } from '../../services/matchService';
import { formatMealTime, type PublicUserProfile } from '../../types';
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
  const [showSkipped, setShowSkipped] = useState(false);
  const top = insets.top + 8;
  const compact = height - top - (desktop ? 0 : 62 + Math.max(8, insets.bottom)) < 680;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardHeight = Math.max(156, Math.min(340, width - 40, Math.round(height * 0.35)));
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
  const { items, lastSkipped, skippedCount, skippedItems, review } = buddyDeck(eligible, skipped, passed?.restored);
  const current = items[0];
  const currentId = current?.profile.user_id ?? '';
  const swipe = useBuddySwipe({ uid: currentId, busy: sending, onSkip: skip, onInterest: expressInterest });

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [currentId, showSkipped, filtersOpen]);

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

  function restore(id: string) {
    if (sendingRef.current) return;
    setPassed({ key: storageKey, ids: skipped.filter(key => key !== id), restored: id });
    setFeedback(undefined);
    setShowSkipped(false);
  }

  function undoSkip() {
    if (lastSkipped) restore(lastSkipped);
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

  const historyOpen = canBrowse && showSkipped;
  const browsing = !isLoading && !historyOpen && !!current;
  const showOptions = canBrowse && !isLoading && !historyOpen && (!current || filtersOpen);
  const mealSummary = profile?.available_meal_times.map(formatMealTime).join(', ');

  return <GestureHandlerRootView style={[styles.screen, { paddingTop: top }]}>
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>Discover</Text>
      {profile ? <NearbyRestaurants autoLocate onSelect={onChooseRestaurant} renderTrigger={open => (
        <Pressable accessibilityRole="button" accessibilityLabel="Nearby restaurants" onPress={open}
          style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
          <Ionicons name="map-outline" size={22} color={colors.text} />
        </Pressable>
      )} /> : null}
      {canBrowse ? <Pressable accessibilityRole="button" accessibilityLabel="Filter buddies" disabled={sending}
        accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen(open => !open)}
        style={({ pressed }) => [styles.shortcut, styles.lastShortcut, pressed && styles.pressed]}>
        <Ionicons name="options-outline" size={24} color={filtersOpen || activeFilters.length ? colors.primary : colors.text} />
        {activeFilters.length ? <View style={styles.dot} /> : null}
      </Pressable> : null}
    </View>
    {canBrowse ? <View style={styles.tabs} accessibilityRole="tablist">
      <DeckTab label="For you" count={items.length} selected={!historyOpen} disabled={sending} onPress={() => setShowSkipped(false)} />
      <DeckTab label="Skipped" count={skippedCount} selected={historyOpen} disabled={sending} onPress={() => setShowSkipped(true)} />
    </View> : null}
    <ScrollView ref={scroll} directionalLockEnabled showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} enabled={!sending} />}>
      {canBrowse && filtersOpen ? (
        <View style={styles.filterGroup} accessibilityLabel="Match filters">
          <Filter label="All" selected={!activeFilters.length} disabled={sending} onPress={() => changeFilters([])} />
          {available.map(filter => <Filter key={filter.id} label={filter.label} hint={filter.hint}
            selected={activeFilters.includes(filter.id)} disabled={sending} onPress={() => changeFilters(activeFilters.includes(filter.id)
              ? activeFilters.filter(id => id !== filter.id) : [...activeFilters, filter.id])} />)}
        </View>
      ) : null}
      {feedback?.tone === 'error' ? <View style={styles.feedback}><Notice {...feedback} /></View> : null}
      {isLoading ? <ActivityIndicator accessibilityLabel="Loading matches" color={colors.primary} style={styles.loader} /> :
        historyOpen ? <SkippedList matches={skippedItems} onRestore={restore} filtered={!!activeFilters.length}
          onClear={() => changeFilters([])} onReview={() => {
            setPassed({ key: storageKey, ids: review() });
            setShowSkipped(false);
          }} /> :
        !current ? <EmptyDeck error={error} incomplete={incomplete} refreshing={refreshing}
          onEdit={onEdit} onRetry={onRetry} onRefresh={onRefresh}
          onClear={activeFilters.length ? () => changeFilters([]) : undefined}
          skippedCount={skippedCount} onUndo={undoSkip} /> : null}
      {showOptions ? <Pressable accessibilityRole="button" accessibilityLabel="Edit dining preferences" onPress={onEdit}
        style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
        <Ionicons name="restaurant-outline" size={21} color={colors.text} />
        <View style={styles.optionCopy}>
          <Text style={styles.optionLabel}>Dining preferences</Text>
          <Text numberOfLines={1} style={styles.hint}>{mealSummary}</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </Pressable> : null}
      {profile ? <Rediscover key={profile.user_id} profile={profile} visible={showOptions} /> : null}
      {browsing && current ? <BuddySwipeCard candidate={current} next={items[1]} busy={sending}
        height={cardHeight} compact={compact} swipe={swipe} onProfile={() => onSelect(current)} /> : null}
      {sending || (feedback && feedback.tone !== 'error') ? <Animated.View pointerEvents="none"
        style={[styles.toast, !sending && { opacity: swipe.restingOpacity }]}>
        {sending ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Ionicons name={feedback?.tone === 'info' ? 'information-circle' : 'checkmark-circle'} color="#FFFFFF" size={18} />}
        <Text numberOfLines={2} accessibilityLiveRegion="polite" style={styles.sent}>
          {sending ? `Inviting ${inviting}…` : feedback?.message}
        </Text>
      </Animated.View> : null}
    </ScrollView>
    {browsing && current ? <BuddyActions returning={!!current.previousChatId} name={current.profile.display_name} busy={sending}
      compact={compact} swipe={swipe} onUndo={lastSkipped ? undoSkip : undefined} /> : null}
  </GestureHandlerRootView>;
}

function DeckTab({ label, count, selected, disabled, onPress }: {
  label: string; count: number; selected: boolean; disabled: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected, disabled }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [styles.tab, selected && styles.selectedTab, pressed && styles.pressed]}>
    <Text style={[styles.tabText, selected && styles.selectedText]}>{label}</Text>
    {count > 0 ? <Text style={styles.count}>{count}</Text> : null}
  </Pressable>;
}

function SkippedList({ matches, onRestore, onReview, onClear, filtered }: {
  matches: MatchCandidate[]; onRestore: (id: string) => void; onReview: () => void; onClear: () => void; filtered: boolean;
}) {
  const [limit, setLimit] = useState(10);
  return <View>
    <View style={styles.listHeader}>
      <Text style={styles.listTitle}>{matches.length ? 'Recently skipped' : filtered ? 'No skips for these filters' : 'No skipped buddies'}</Text>
      {matches.length > 1 ? <Pressable accessibilityRole="button" onPress={onReview} style={styles.link}>
        <Text style={styles.linkLabel}>Review all</Text>
      </Pressable> : null}
    </View>
    {matches.length ? matches.slice(0, limit).map(match => {
      const { profile } = match;
      const key = skipKey(match);
      return <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Restore ${profile.display_name} to For you`}
        onPress={() => onRestore(key)} style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
        <ProfileAvatar uid={profile.user_id} name={profile.display_name} size={44} />
        <View style={styles.optionCopy}>
          <Text numberOfLines={1} style={styles.optionLabel}>{profile.display_name}</Text>
          <Text style={styles.hint}>{match.score}% match</Text>
        </View>
        <Ionicons name="arrow-undo-outline" size={20} color={colors.primary} />
      </Pressable>;
    }) : <Text style={styles.emptyHint}>Buddies you skip will appear here while they’re still a match.</Text>}
    {matches.length > limit ? <Pressable accessibilityRole="button" onPress={() => setLimit(n => n + 10)} style={styles.link}>
      <Text style={styles.linkLabel}>Show more</Text>
    </Pressable> : null}
    {filtered ? <Pressable accessibilityRole="button" onPress={onClear} style={styles.link}>
      <Text style={styles.linkLabel}>Clear filters</Text>
    </Pressable> : null}
  </View>;
}

function Rediscover({ profile, visible }: { profile: PublicUserProfile; visible: boolean }) {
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
  return <>
    <Pressable accessibilityRole="button" disabled={active || saving} accessibilityState={{ disabled: active || saving, busy: saving }}
      onPress={() => confirm({
        title: 'Show your profile again?',
        message: 'Past dining buddies and people who skipped you can see you again when they refresh Discover. You can do this once every 24 hours.',
        confirmLabel: 'Show me again',
        onConfirm: publish,
      })}
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
      {saving ? <ActivityIndicator color={colors.primary} /> :
        <Ionicons name={active ? 'checkmark-circle' : 'eye-outline'} size={21} color={active ? colors.success : colors.text} />}
      <View accessibilityLiveRegion="polite" style={styles.optionCopy}>
        <Text style={styles.optionLabel}>{label}</Text>
        <Text style={[styles.hint, !!error && styles.error]}>{hint}</Text>
      </View>
      {!active && !saving ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </Pressable>
    {dialog}
  </>;
}

type EmptyDeckProps = Pick<Props, 'error' | 'incomplete' | 'refreshing' | 'onRetry' | 'onEdit' | 'onRefresh'> & {
  skippedCount: number;
  onUndo: () => void;
  onClear?: () => void;
};

function EmptyDeck({ error, incomplete, refreshing, onRetry, onEdit, onRefresh, skippedCount, onUndo, onClear }: EmptyDeckProps) {
  const state: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; hint: string; action: string; onPress: () => void } = error ? {
    icon: 'refresh', title: 'Couldn’t load buddies', hint: 'Check your connection and try again.', action: 'Try again', onPress: onRetry,
  } : incomplete ? {
    icon: 'pencil-outline', title: 'Set your dining preferences', hint: 'Choose a meal time and food to start matching.', action: 'Complete profile', onPress: onEdit,
  } : skippedCount ? {
    icon: 'arrow-undo-outline', title: 'You’re all caught up', action: 'Undo last skip', onPress: onUndo,
    hint: onClear ? 'You’ve seen everyone who fits your filters.' : 'You can revisit people in Skipped or check back later for new matches.',
  } : onClear ? {
    icon: 'options-outline', title: 'No matches yet', hint: 'Try fewer filters to see more buddies.', action: 'Clear filters', onPress: onClear,
  } : {
    icon: 'refresh', title: 'No new buddies yet', hint: 'Check back before your next meal.', action: 'Refresh matches', onPress: onRefresh,
  };

  return <View style={styles.empty}>
    <Text accessibilityRole="header" style={styles.emptyTitle}>{state.title}</Text>
    <Text style={styles.emptyHint}>{state.hint}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={state.action} onPress={state.onPress}
      disabled={refreshing} accessibilityState={{ disabled: refreshing, busy: refreshing }}
      style={({ pressed }) => [styles.primaryAction, pressed && styles.pressed]}>
      {refreshing ? <ActivityIndicator color={colors.card} /> : <Ionicons name={state.icon} size={19} color={colors.card} />}
      <Text style={styles.primaryLabel}>{refreshing ? 'Refreshing…' : state.action}</Text>
    </Pressable>
    {skippedCount > 0 && onClear ? <Pressable accessibilityRole="button" onPress={onClear}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <Text style={styles.linkLabel}>Clear filters</Text>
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
  screen: { flex: 1, backgroundColor: colors.card },
  heading: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20,
    flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  title: { flex: 1, fontSize: 30, fontWeight: '700', letterSpacing: -1, color: colors.text },
  shortcut: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  lastShortcut: { marginRight: -10 },
  dot: { position: 'absolute', top: 7, right: 7, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  tabs: { width: '100%', maxWidth: 560, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: 20,
    gap: 26, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  tab: { flexDirection: 'row', gap: 7, alignItems: 'center', paddingVertical: 12, minHeight: 48,
    borderBottomWidth: 2, borderColor: 'transparent', flexShrink: 1 },
  selectedTab: { borderColor: colors.primary },
  tabText: { color: colors.textMuted, fontSize: 16, fontWeight: '500', flexShrink: 1 },
  selectedText: { color: colors.text, fontWeight: '700' },
  count: { color: colors.textMuted, fontSize: 13, fontVariant: ['tabular-nums'] },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 24 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 15, paddingVertical: 17,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  optionCopy: { flex: 1, gap: 4 },
  optionLabel: { fontSize: 16, fontWeight: '600', color: colors.text },
  hint: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger },
  listHeader: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 48, marginBottom: 6 },
  listTitle: { flex: 1, color: colors.text, fontWeight: '600', fontSize: 18 },
  filterGroup: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, marginBottom: 14 },
  filter: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  filterLabel: { overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
    backgroundColor: colors.background, fontSize: 14, fontWeight: '500', color: colors.textMuted },
  filterLabelActive: { backgroundColor: colors.primarySoft, color: colors.primaryDark, fontWeight: '600' },
  toast: { position: 'absolute', top: 26, flexDirection: 'row', gap: 6, alignSelf: 'center', alignItems: 'center',
    maxWidth: '86%', paddingHorizontal: 14, paddingVertical: 9, backgroundColor: '#202430EF', borderRadius: 20, elevation: 8 },
  sent: { color: colors.card, fontWeight: '600', fontSize: 13, flexShrink: 1 },
  empty: { alignItems: 'flex-start', paddingTop: 24, paddingBottom: 40 },
  emptyTitle: { fontSize: 24, fontWeight: '700', color: colors.text, letterSpacing: -0.6 },
  emptyHint: { fontSize: 16, lineHeight: 23, color: colors.textMuted, marginTop: 8 },
  primaryAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12,
    paddingHorizontal: 20, paddingVertical: 12, minHeight: 46, marginTop: 24, backgroundColor: colors.primary },
  primaryLabel: { fontSize: 15, fontWeight: '600', color: colors.card, flexShrink: 1 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkLabel: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  feedback: { marginBottom: 10 },
  loader: { marginTop: 40 },
  pressed: { opacity: 0.6 },
});
