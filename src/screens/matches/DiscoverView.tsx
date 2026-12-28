import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, ScrollView, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileAvatar } from '../../components/ProfilePhoto';
import { NearbyRestaurants } from '../../components/NearbyRestaurants';
import { colors } from '../../theme/colors';
import { people, ink, rule, serif } from '../../theme/people';
import { AreaPicker, type AreaProps } from './AreaPicker';
import { campuses, isCurrentArea, radii, type Radius, specificFoods, type MatchCandidate } from '../../services/matchService';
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
  { id: 'meals', hint: 'Same meal time', includes: (m: MatchCandidate) => m.sharedMealTimes.length > 0 },
  { id: 'food', hint: 'Same food preference', includes: (m: MatchCandidate) => m.sharedFoodPreferences.length > 0 },
  { id: 'spot', hint: 'Same dining spot', includes: (m: MatchCandidate) => m.sameDiningLocation },
] as const;
type FilterId = typeof filters[number]['id'];
type Props = AreaProps & {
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

export function DiscoverView({ area, onChangeArea, profile, incomplete, matches, loading, refreshing, error, onRefresh, onRetry, onEdit, onChooseRestaurant, onChat, onSelect, onRemoveCandidate }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const desktop = width >= 1000;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);
  const top = insets.top + 8;
  const compact = height - top - (desktop ? 0 : 62 + Math.max(8, insets.bottom)) < 680;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const portraitSize = Math.round(Math.min(width * 0.30, compact ? 88 : 112, height * 0.15));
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

  const radiusKey = `buddy-radius:${uid}`;
  const [radius, setRadius] = useState<Radius>(5);
  useEffect(() => {
    if (!uid) return;
    let current = true;
    void AsyncStorage.getItem(radiusKey).then(value => {
      const saved = radii.find(km => String(km) === value);
      if (saved && current) setRadius(saved);
    }).catch(() => undefined);
    return () => { current = false; };
  }, [radiusKey, uid]);

  function changeRadius(km: Radius) {
    setRadius(km);
    void AsyncStorage.setItem(radiusKey, String(km)).catch(() => undefined);
  }

  const location = profile?.dining_location.trim();
  const available = filters.filter(filter => {
    if (filter.id === 'spot') return !!location;
    if (filter.id === 'food') return !!profile && specificFoods(profile).length > 0;
    return true;
  });
  const activeFilters = active.filter(id => available.some(filter => filter.id === id));
  const canBrowse = !incomplete && !error && isCurrentArea(area);
  const areaName = area && 'campus' in area ? campuses[area.campus]?.name : 'Near me';
  const eligible = canBrowse ? matches.filter(match => match.distanceKm <= radius && available.every(filter => !activeFilters.includes(filter.id) || filter.includes(match))) : [];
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
  const filtering = !!profile && filtersOpen && !error;
  const needsArea = !filtering && !error && !incomplete && !isLoading && !canBrowse;
  const browsing = !isLoading && !historyOpen && !filtering && !!current;
  const resultCount = historyOpen ? skippedCount : items.length;
  const showVisibility = canBrowse && !isLoading && (filtering || (!historyOpen && !current));

  return <GestureHandlerRootView style={[people.screen, { paddingTop: top }]}>
    <View style={[people.header, styles.heading]}>
      {filtering || historyOpen ? <Pressable accessibilityRole="button" accessibilityLabel="Back"
        onPress={() => filtering ? setFiltersOpen(false) : setShowSkipped(false)}
        style={({ pressed }) => [people.icon, styles.back, pressed && people.pressed]}>
        <Ionicons name="chevron-back" size={24} color={ink} />
      </Pressable> : null}
      <Text accessibilityRole="header" style={[people.title, width < 360 && styles.smallTitle]}>
        {filtering ? 'Filters' : historyOpen ? 'Skipped' : 'Discover'}
      </Text>
      {filtering ? <Pressable accessibilityRole="button" onPress={() => { changeFilters([]); changeRadius(5); }}
        style={({ pressed }) => [styles.link, pressed && people.pressed]}>
        <Text style={styles.linkLabel}>Reset</Text>
      </Pressable> : <>
        {canBrowse && !historyOpen ? <Pressable accessibilityRole="button" accessibilityLabel={`Skipped buddies, ${skippedCount}`}
          disabled={sending} onPress={() => setShowSkipped(true)} style={({ pressed }) => [people.icon, pressed && people.pressed]}>
          <Ionicons name="time-outline" size={23} color={ink} />
        </Pressable> : null}
        {profile && !historyOpen ? <NearbyRestaurants autoLocate onSelect={onChooseRestaurant} renderTrigger={open => (
          <Pressable accessibilityRole="button" accessibilityLabel="Nearby restaurants" onPress={open}
            style={({ pressed }) => [people.icon, pressed && people.pressed]}>
            <Ionicons name="map-outline" size={21} color={ink} />
          </Pressable>
        )} /> : null}
        {profile && !error && !needsArea ? <Pressable accessibilityRole="button" accessibilityLabel="Filter buddies" disabled={sending}
          onPress={() => setFiltersOpen(true)} style={({ pressed }) => [people.icon, styles.lastShortcut, pressed && people.pressed]}>
          <Ionicons name="options-outline" size={23} color={activeFilters.length ? colors.primary : ink} />
          {activeFilters.length ? <View style={styles.dot} /> : null}
        </Pressable> : null}
      </>}
    </View>
    {canBrowse && !filtering && !historyOpen && !isLoading ? <Pressable accessibilityRole="button" disabled={sending}
      onPress={() => setFiltersOpen(true)} style={({ pressed }) => [styles.heading, styles.area, pressed && people.pressed]}>
      <Ionicons name="location-outline" color={colors.textMuted} size={16} />
      <Text style={styles.hint}>{areaName} · Within {radius} km</Text>
      <Ionicons name="chevron-down" color={colors.textMuted} size={14} />
    </Pressable> : null}
    <View style={[styles.stage, browsing && styles.centered]}>
      <ScrollView ref={scroll} directionalLockEnabled showsVerticalScrollIndicator={false}
        style={browsing && styles.deckScroll}
        contentContainerStyle={[styles.content, browsing && styles.deckContent,
          !browsing && !filtering && !historyOpen && !needsArea && styles.centered]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} enabled={!sending && !filtering} />}>
        {needsArea || filtering ? <AreaPicker area={area} onChangeArea={onChangeArea} radius={radius} onRadius={changeRadius} /> : null}
        {filtering ? <>
          <Text style={styles.sectionTitle}>Match on</Text>
          {available.map(filter => {
            const checked = activeFilters.includes(filter.id);
            return <Pressable key={filter.id} accessibilityRole="checkbox" accessibilityState={{ checked }}
              onPress={() => changeFilters(checked ? activeFilters.filter(id => id !== filter.id) : [...activeFilters, filter.id])}
              style={({ pressed }) => [styles.option, pressed && people.pressed]}>
              <Text style={styles.optionLabel}>{filter.hint}</Text>
              <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={23}
                color={checked ? colors.primary : colors.textMuted} />
            </Pressable>;
          })}
          <Text style={styles.sectionTitle}>My profile</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Edit dining preferences" onPress={onEdit}
            style={({ pressed }) => [styles.option, pressed && people.pressed]}>
            <Ionicons name="restaurant-outline" size={20} color={ink} />
            <View style={styles.optionCopy}>
              <Text style={styles.optionLabel}>Dining preferences</Text>
              <Text numberOfLines={1} style={styles.hint}>{profile?.available_meal_times.map(formatMealTime).join(', ')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </Pressable>
        </> : null}
        {!filtering && feedback?.tone === 'error' ? <View style={styles.feedback}><Notice {...feedback} /></View> : null}
        {filtering || needsArea ? null : isLoading ? <ActivityIndicator accessibilityLabel="Loading matches" color={colors.primary} style={styles.loader} /> :
          historyOpen ? <SkippedList matches={skippedItems} onRestore={restore} filtered={!!activeFilters.length}
            onClear={() => changeFilters([])} onReview={() => {
              setPassed({ key: storageKey, ids: review() });
              setShowSkipped(false);
            }} /> :
          !current ? <EmptyDeck radius={radius} onArea={() => setFiltersOpen(true)} error={error} incomplete={incomplete} refreshing={refreshing}
            onEdit={onEdit} onRetry={onRetry}
            onClear={activeFilters.length ? () => changeFilters([]) : undefined}
            skippedCount={skippedCount} onUndo={undoSkip} onSkipped={() => setShowSkipped(true)} /> : null}
        {profile ? <Rediscover key={profile.user_id} profile={profile} visible={showVisibility} compact={!filtering} /> : null}
        {browsing && current ? <BuddySwipeCard candidate={current} next={items[1]} busy={sending}
          portraitSize={portraitSize} compact={compact} swipe={swipe} onProfile={() => onSelect(current)} /> : null}
        {sending || (feedback && feedback.tone !== 'error') ? <Animated.View pointerEvents="none"
          style={[styles.toast, !sending && { opacity: swipe.restingOpacity }]}>
          {sending ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Ionicons name={feedback?.tone === 'info' ? 'information-circle' : 'checkmark-circle'} color="#FFFFFF" size={18} />}
          <Text numberOfLines={2} accessibilityLiveRegion="polite" style={styles.sent}>
            {sending ? `Inviting ${inviting}…` : feedback?.message}
          </Text>
        </Animated.View> : null}
      </ScrollView>
      {filtering ? <Pressable accessibilityRole="button" onPress={() => setFiltersOpen(false)}
        style={({ pressed }) => [styles.primaryAction, styles.done, pressed && people.pressed]}>
        <Text style={styles.primaryLabel}>{isLoading || !resultCount ? 'Done'
          : historyOpen ? `View skipped (${resultCount})` : `Show ${resultCount} ${resultCount === 1 ? 'match' : 'matches'}`}</Text>
      </Pressable> : null}
      {browsing && current ? <BuddyActions returning={!!current.previousChatId} name={current.profile.display_name} busy={sending}
        compact={compact} swipe={swipe} onUndo={lastSkipped ? undoSkip : undefined} /> : null}
    </View>
  </GestureHandlerRootView>;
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
      return <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Restore ${profile.display_name} to Discover`}
        onPress={() => onRestore(key)} style={({ pressed }) => [styles.option, pressed && people.pressed]}>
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
  return <>
    <Pressable accessibilityRole="button" disabled={active || saving} accessibilityState={{ disabled: active || saving, busy: saving }}
      onPress={() => confirm({
        title: 'Show your profile again?',
        message: 'Past dining buddies and people who skipped you can see you again when they refresh Discover. You can do this once every 24 hours.',
        confirmLabel: 'Show me again',
        onConfirm: publish,
      })}
      style={({ pressed }) => [compact ? styles.visibility : styles.option, pressed && people.pressed]}>
      {saving ? <ActivityIndicator color={colors.primary} /> :
        <Ionicons name={active ? 'checkmark-circle' : 'eye-outline'} size={19} color={active ? colors.success : colors.textMuted} />}
      <View accessibilityLiveRegion="polite" style={compact ? styles.visibilityCopy : styles.optionCopy}>
        <Text style={compact ? styles.visibilityText : styles.optionLabel}>{label}</Text>
        {!compact || active || error ? <Text style={[styles.hint, !!error && styles.error]}>{hint}</Text> : null}
      </View>
      {!compact && !active && !saving ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </Pressable>
    {dialog}
  </>;
}

type EmptyDeckProps = Pick<Props, 'error' | 'incomplete' | 'refreshing' | 'onRetry' | 'onEdit'> & {
  radius: Radius;
  onArea: () => void;
  skippedCount: number;
  onUndo: () => void;
  onSkipped: () => void;
  onClear?: () => void;
};

function EmptyDeck({ radius, onArea, error, incomplete, refreshing, onRetry, onEdit, skippedCount, onUndo, onSkipped, onClear }: EmptyDeckProps) {
  const state: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; hint: string; action: string; onPress: () => void } = error ? {
    icon: 'refresh', title: 'Couldn’t load buddies', hint: 'Check your connection and try again.', action: 'Try again', onPress: onRetry,
  } : incomplete ? {
    icon: 'pencil-outline', title: 'Set your dining preferences', hint: 'Choose a meal time and food to start matching.', action: 'Complete profile', onPress: onEdit,
  } : skippedCount ? {
    icon: 'arrow-undo-outline', title: 'You’re all caught up', action: 'Undo last skip', onPress: onUndo,
    hint: onClear ? 'You’ve seen everyone who fits your filters.' : 'Check back later for new matches.',
  } : onClear ? {
    icon: 'options-outline', title: 'No matches yet', hint: 'Try fewer filters to see more buddies.', action: 'Clear filters', onPress: onClear,
  } : {
    icon: 'location-outline', title: `No matches within ${radius} km`, hint: 'Try another area or pull down to refresh.', action: 'Change area', onPress: onArea,
  };

  return <View style={styles.empty}>
    <Text accessibilityRole="header" style={styles.emptyTitle}>{state.title}</Text>
    <Text style={styles.emptyHint}>{state.hint}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={state.action} onPress={state.onPress}
      disabled={refreshing} accessibilityState={{ disabled: refreshing, busy: refreshing }}
      style={({ pressed }) => [styles.primaryAction, pressed && people.pressed]}>
      {refreshing ? <ActivityIndicator color={colors.card} /> : <Ionicons name={state.icon} size={19} color={colors.card} />}
      <Text style={styles.primaryLabel}>{refreshing ? 'Refreshing…' : state.action}</Text>
    </Pressable>
    {skippedCount > 0 ? <Pressable accessibilityRole="button" onPress={onSkipped}
      style={({ pressed }) => [styles.link, pressed && people.pressed]}>
      <Text style={styles.linkLabel}>View skipped ({skippedCount})</Text>
    </Pressable> : null}
    {skippedCount > 0 && onClear ? <Pressable accessibilityRole="button" onPress={onClear}
      style={({ pressed }) => [styles.link, pressed && people.pressed]}>
      <Text style={styles.linkLabel}>Clear filters</Text>
    </Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  heading: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 24 },
  area: { flexDirection: 'row', gap: 5, alignItems: 'center', minHeight: 40 },
  smallTitle: { fontSize: 26 },
  back: { marginLeft: -14 },
  lastShortcut: { marginRight: -10 },
  dot: { position: 'absolute', top: 7, right: 7, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  content: { flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 16 },
  stage: { flex: 1 },
  centered: { justifyContent: 'center' },
  // Keep actions close to short cards and reachable when a long card scrolls.
  deckScroll: { flexGrow: 0, flexShrink: 1 },
  deckContent: { maxWidth: 408 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, justifyContent: 'space-between',
    borderTopWidth: 1, borderColor: rule },
  optionCopy: { flex: 1, gap: 4 },
  optionLabel: { flexShrink: 1, fontSize: 16, fontWeight: '500', color: ink },
  hint: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger },
  sectionTitle: { fontWeight: '600', fontSize: 17, color: ink, marginTop: 18, marginBottom: 14 },
  listHeader: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 48, marginBottom: 6 },
  listTitle: { flex: 1, color: ink, fontWeight: '600', fontSize: 17 },
  toast: { position: 'absolute', top: 12, flexDirection: 'row', gap: 6, alignSelf: 'center', alignItems: 'center',
    maxWidth: '90%', paddingHorizontal: 14, paddingVertical: 10, backgroundColor: ink, borderRadius: 20, elevation: 8 },
  sent: { color: colors.card, fontWeight: '600', fontSize: 13, flexShrink: 1 },
  empty: { alignItems: 'center', paddingTop: 20, paddingBottom: 8 },
  emptyTitle: { fontFamily: serif, fontSize: 30, color: ink, textAlign: 'center', letterSpacing: -0.6 },
  emptyHint: { fontSize: 15, lineHeight: 22, color: colors.textMuted, marginTop: 9, textAlign: 'center', maxWidth: 300 },
  primaryAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 25,
    paddingHorizontal: 24, paddingVertical: 12, minHeight: 48, marginTop: 26, marginBottom: 6, backgroundColor: ink },
  primaryLabel: { fontSize: 15, fontWeight: '600', color: colors.card, flexShrink: 1 },
  done: { marginVertical: 14, width: '84%', maxWidth: 430, alignSelf: 'center' },
  link: { minHeight: 44, justifyContent: 'center' },
  linkLabel: { color: colors.primaryDark, fontSize: 15, fontWeight: '500' },
  visibility: { flexDirection: 'row', gap: 8, alignItems: 'center', alignSelf: 'center', minHeight: 44, paddingHorizontal: 10 },
  visibilityCopy: { alignItems: 'center', gap: 3, flexShrink: 1 },
  visibilityText: { fontSize: 14, color: colors.textMuted, fontWeight: '500' },
  feedback: { marginBottom: 10 },
  loader: { marginTop: 40 },
});
