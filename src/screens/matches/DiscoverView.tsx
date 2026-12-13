import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileAvatar } from '../../components/ProfilePhoto';
import { NearbyRestaurants } from '../../components/NearbyRestaurants';
import { colors } from '../../theme/colors';
import type { MatchCandidate } from '../../services/matchService';
import type { PublicUserProfile } from '../../types';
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
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const desktop = width >= 1000;
  const usableHeight = height - insets.top - (desktop ? 0 : 62 + Math.max(8, insets.bottom));
  const compact = usableHeight < 680;
  // Reserve space for the filters, profile summary and both actions above the tab bar.
  const coverHeight = Math.round(Math.min(390, width - 32, Math.max(152, usableHeight - (compact ? 376 : 424))));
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

  useEffect(() => {
    if (feedback?.tone !== 'success') return;
    const timer = setTimeout(() => setFeedback(undefined), 2600);
    return () => clearTimeout(timer);
  }, [feedback]);

  function skip() {
    if (!current || sendingRef.current) return;
    setFeedback(undefined);
    setPassed({ key: storageKey, ids: [...skipped, current.profile.user_id].slice(-300) });
  }

  async function expressInterest(animateOut: () => Promise<void>) {
    if (!uid || !current || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setFeedback(undefined);
    try {
      await sendBuddyRequest(uid, current.profile.user_id);
      await animateOut();
      onInterested(current.profile.user_id);
      setFeedback({ message: `Invite sent to ${current.profile.display_name}`, tone: 'success' });
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : 'Could not send the request. Try again.', tone: 'error' });
    } finally { sendingRef.current = false; setSending(false); }
  }

  return <ScrollView
    style={styles.screen}
    showsVerticalScrollIndicator={false}
    contentContainerStyle={[styles.content, { paddingTop: insets.top + (desktop ? 30 : 8) }]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} enabled={!sending} />}
  >
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[styles.title, width < 360 && styles.narrowTitle]}>Food buddies</Text>
      {current && !isLoading ? <Text style={styles.count} accessibilityLabel={`${items.length} remaining`}>{items.length}</Text> : null}
      {profile ? <>
        <NearbyRestaurants autoLocate onSelect={onChooseRestaurant} renderTrigger={open => (
          <Pressable accessibilityRole="button" accessibilityLabel="Nearby restaurants" onPress={open}
            style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
            <Ionicons name="map-outline" size={20} color={colors.text} />
          </Pressable>
        )} />
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit dining preferences"
          style={({ pressed }) => [styles.account, pressed && styles.pressed]}>
          <ProfileAvatar uid={profile.user_id} name={profile.display_name} size={38} />
          <View style={styles.edit}><Ionicons name="pencil" size={10} color={colors.card} /></View>
        </Pressable>
      </> : null}
    </View>
    {canBrowse ? (
      <View style={styles.filterGroup} accessibilityLabel="Match filters">
        <Filter label="All" selected={!activeFilters.length} onPress={() => setActive([])} />
        {available.map(filter => <Filter key={filter.id} label={filter.label} hint={filter.hint}
          selected={activeFilters.includes(filter.id)} onPress={() => setActive(current => current.includes(filter.id)
            ? current.filter(id => id !== filter.id) : [...current, filter.id])} />)}
      </View>
    ) : null}
    {feedback ? <View style={styles.feedback}><Notice {...feedback} /></View> : null}
    {isLoading ? <ActivityIndicator accessibilityLabel="Loading matches" color={colors.primary} style={styles.loader} /> : current ?
      <BuddySwipeCard candidate={current} next={items[1]} busy={sending}
        compact={compact} coverHeight={coverHeight} onSkip={skip}
        onInterest={expressInterest} onProfile={() => onSelect(current)} /> :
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
    style={({ pressed }) => [styles.filter, pressed && styles.pressed]}>
    <Text style={[styles.filterLabel, selected && styles.filterLabelActive]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF9F3' },
  content: { width: '100%', maxWidth: 504, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 24 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  count: { fontSize: 13, fontWeight: '700', color: '#943B13', paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: 14, overflow: 'hidden', backgroundColor: '#FFE9D7' },
  title: { flexShrink: 1, fontSize: 26, fontWeight: '800', letterSpacing: -0.9, color: colors.text },
  narrowTitle: { fontSize: 22, letterSpacing: -0.6 },
  shortcut: { marginLeft: 'auto', width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22,
    backgroundColor: colors.card, borderWidth: 1, borderColor: '#EAE3DC' },
  account: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  edit: { position: 'absolute', right: 0, bottom: 1, width: 19, height: 19, alignItems: 'center',
    justifyContent: 'center', borderRadius: 10, backgroundColor: colors.text, borderWidth: 2, borderColor: '#FFF9F3' },
  filterGroup: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, marginBottom: 10 },
  filter: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  filterLabel: { overflow: 'hidden', paddingHorizontal: 11, paddingVertical: 8, borderRadius: 18,
    backgroundColor: '#F3ECE4', fontSize: 13, fontWeight: '600', color: '#59524E' },
  filterLabelActive: { backgroundColor: colors.text, color: colors.card },
  empty: { flexDirection: 'row', gap: 11, alignItems: 'flex-start', paddingTop: 10, paddingBottom: 6 },
  emptyIcon: { width: 39, height: 39, borderRadius: 12, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  emptyBody: { flex: 1, minWidth: 0 },
  emptyTitle: { fontSize: 15, color: colors.text, fontWeight: '700', paddingTop: 2 },
  emptyAction: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  emptyActionLabel: { color: colors.primaryDark, fontSize: 13, fontWeight: '600' },
  feedback: { alignSelf: 'center', width: '100%', maxWidth: 490, marginBottom: 8 },
  loader: { marginTop: 26 },
  pressed: { opacity: 0.73 },
});
