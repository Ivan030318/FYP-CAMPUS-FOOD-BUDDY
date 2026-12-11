import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileAvatar } from '../../components/ProfilePhoto';
import { CampusBrand } from '../../components/CampusBrand';
import { NearbyRestaurants } from '../../components/NearbyRestaurants';
import { colors } from '../../theme/colors';
import type { MatchCandidate } from '../../services/matchService';
import { formatMealTime, type PublicUserProfile } from '../../types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sendBuddyRequest } from '../../services/requestService';
import { Notice } from '../../components/Notice';
import { BuddySwipeCard } from './BuddySwipeCard';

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
  onSelect: (match: MatchCandidate) => void;
  onInterested: (uid: string) => void;
};

export function DiscoverView({ profile, incomplete, matches, loading, refreshing, error, onRefresh, onRetry, onEdit, onChooseRestaurant, onSelect, onInterested }: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const desktop = width >= 1000;
  const [active, setActive] = useState<FilterId[]>([]);
  const [passed, setPassed] = useState<{ key: string; ids: string[] }>();
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; tone: 'success' | 'error' }>();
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
    if (passed && passed.key === storageKey) void AsyncStorage.setItem(storageKey, JSON.stringify(passed.ids)).catch(() => undefined);
  }, [passed, storageKey]);

  const location = profile?.dining_location.trim();
  const available = filters.filter(filter => filter.id !== 'spot' || location);
  const activeFilters = active.filter(id => available.some(filter => filter.id === id));
  const canBrowse = !incomplete && !error;
  const eligible = canBrowse ? matches.filter(match => available.every(filter => !activeFilters.includes(filter.id) || filter.includes(match))) : [];
  const skipped = passed?.key === storageKey ? passed.ids : [];
  const isLoading = loading || (!!storageKey && passed?.key !== storageKey);
  const items = eligible.filter(match => !skipped.includes(match.profile.user_id));
  const current = items[0];
  const canReview = eligible.length > items.length;

  function skip() {
    if (!current || sendingRef.current) return;
    setFeedback(undefined);
    setPassed({ key: storageKey, ids: [...skipped, current.profile.user_id].slice(-300) });
  }

  async function expressInterest() {
    if (!uid || !current || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setFeedback(undefined);
    try {
      await sendBuddyRequest(uid, current.profile.user_id);
      onInterested(current.profile.user_id);
      setFeedback({ message: `Request sent to ${current.profile.display_name}`, tone: 'success' });
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : 'Could not send the request. Try again.', tone: 'error' });
    } finally { sendingRef.current = false; setSending(false); }
  }
  const meals = profile?.available_meal_times ?? [];
  const preferencesSummary = meals.length > 0
    ? `${formatMealTime(meals[0])}${meals.length > 1 ? ` +${meals.length - 1}` : ''}`
    : 'Set meal times';

  return <ScrollView
    style={styles.screen}
    showsVerticalScrollIndicator={false}
    contentContainerStyle={[styles.content, { paddingTop: insets.top + (desktop ? 43 : 8) }, desktop && styles.contentWide]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
    <View>
      {!desktop ? <View style={styles.mobileHeader}>
        <CampusBrand />
        {profile ? <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit your profile" style={styles.account}>
          <ProfileAvatar uid={profile.user_id} name={profile.display_name} size={34} />
        </Pressable> : null}
      </View> : null}
      <View style={styles.pageHeading}>
        <Text accessibilityRole="header" style={[styles.pageTitle, desktop && styles.pageTitleWide]}>Food buddies</Text>
        {canBrowse && !isLoading && items.length > 0 ? <Text style={styles.count}>{items.length} {items.length === 1 ? 'buddy' : 'buddies'}</Text> : null}
      </View>
      {profile ? <View style={[styles.shortcuts, desktop && styles.shortcutsWide]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit dining preferences" onPress={onEdit}
          style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
          <Ionicons name="options-outline" size={19} color={colors.primaryDark} />
          <View style={styles.shortcutText}>
            <Text style={styles.shortcutLabel}>Preferences</Text>
            <Text numberOfLines={1} style={styles.shortcutHint}>{preferencesSummary}</Text>
          </View>
        </Pressable>
        <NearbyRestaurants autoLocate onSelect={onChooseRestaurant} renderTrigger={open => (
          <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Nearby restaurants"
            style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
            <Ionicons name="map-outline" size={19} color={colors.primaryDark} />
            <Text style={[styles.shortcutText, styles.shortcutLabel]}>Nearby restaurants</Text>
          </Pressable>
        )} />
      </View> : null}
      {canBrowse ? (
        <View style={styles.filterGroup} accessibilityLabel="Match filters">
          <Filter label="All" selected={activeFilters.length === 0} onPress={() => setActive([])} />
          {available.map(filter => <Filter key={filter.id} label={filter.label} hint={filter.hint}
            selected={activeFilters.includes(filter.id)} onPress={() => setActive(current => current.includes(filter.id)
              ? current.filter(id => id !== filter.id) : [...current, filter.id])} />)}
        </View>
      ) : null}
    </View>
    {feedback ? <View style={styles.feedback}><Notice {...feedback} /></View> : null}
    {isLoading ? <ActivityIndicator accessibilityLabel="Loading matches" color={colors.primary} style={styles.loader} /> : current ?
      <BuddySwipeCard key={current.profile.user_id} candidate={current} busy={sending} onSkip={skip} onInterest={expressInterest} onProfile={() => onSelect(current)} /> :
      <View style={styles.empty}>
        <View style={styles.emptyIcon}><Ionicons name={error ? 'wifi-outline' : incomplete ? 'options-outline' : 'people-outline'} size={20} color={colors.textMuted} /></View>
        <View style={styles.emptyBody}>
          <Text style={styles.emptyTitle}>{error ? 'Could not load matches' : incomplete ? 'Set your dining preferences' : canReview ? 'You’ve seen these buddies' : activeFilters.length ? 'No matches with these filters' : 'No matches yet'}</Text>
          <Pressable accessibilityRole="button" disabled={refreshing} accessibilityState={{ disabled: refreshing, busy: refreshing }}
            onPress={error ? onRetry : incomplete ? onEdit : canReview ? () => setPassed({ key: storageKey, ids: [] }) : activeFilters.length ? () => setActive([]) : onRefresh}
            style={({ pressed }) => [styles.emptyAction, pressed && styles.pressed]}>
            <Text style={styles.emptyActionLabel}>{refreshing ? 'Refreshing…' : error ? 'Try again' : incomplete ? 'Complete profile' : canReview ? 'Review skipped buddies' : activeFilters.length ? 'Clear filters' : 'Refresh matches'}</Text>
          </Pressable>
        </View>
      </View>}
  </ScrollView>;
}

function Filter({ label, hint, selected, onPress }: { label: string; hint?: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={hint ?? label} accessibilityState={{ selected }}
    style={({ pressed }) => [styles.filter, selected && styles.filterActive, pressed && styles.pressed]}>
    <Text style={[styles.filterLabel, selected && styles.filterLabelActive]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card },
  content: { width: '100%', maxWidth: 1100, alignSelf: 'center', paddingHorizontal: 18, paddingBottom: 30 },
  contentWide: { paddingHorizontal: 32 },
  mobileHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 18 },
  account: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  pageHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  pageTitle: { color: colors.text, fontSize: 32, letterSpacing: -1.2, fontWeight: '800', flexShrink: 1 },
  pageTitleWide: { fontSize: 41, letterSpacing: -1.65 },
  count: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14, marginBottom: 9 },
  shortcutsWide: { maxWidth: 440 },
  shortcut: { flex: 1, minWidth: 122, minHeight: 56, flexDirection: 'row', gap: 8, paddingVertical: 8, paddingHorizontal: 10,
    alignItems: 'center', borderRadius: 13, backgroundColor: colors.background },
  shortcutText: { flex: 1, minWidth: 0 },
  shortcutLabel: { color: colors.text, fontSize: 13, fontWeight: '700', lineHeight: 17 },
  shortcutHint: { color: colors.textMuted, fontSize: 12, lineHeight: 16, marginTop: 1 },
  filterGroup: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, borderBottomWidth: 1, borderColor: colors.border, marginBottom: 14 },
  filter: { minHeight: 44, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center', borderBottomColor: 'transparent', borderBottomWidth: 2 },
  filterActive: { borderBottomColor: colors.primary },
  filterLabel: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  filterLabelActive: { color: colors.primaryDark, fontWeight: '700' },
  empty: { flexDirection: 'row', gap: 11, alignItems: 'flex-start', paddingTop: 10, paddingBottom: 6 },
  emptyIcon: { width: 39, height: 39, borderRadius: 12, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  emptyBody: { flex: 1, minWidth: 0 },
  emptyTitle: { fontSize: 15, color: colors.text, fontWeight: '700', paddingTop: 2 },
  emptyAction: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  emptyActionLabel: { color: colors.primaryDark, fontSize: 13, fontWeight: '600' },
  feedback: { alignSelf: 'center', width: '100%', maxWidth: 490, marginBottom: 8 },
  loader: { marginTop: 26 },
  pressed: { opacity: 0.73 },
});
