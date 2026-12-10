import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { CampusBrand } from '../../components/CampusBrand';
import { NearbyRestaurants } from '../../components/NearbyRestaurants';
import { colors } from '../../theme/colors';
import type { MatchCandidate } from '../../services/matchService';
import { formatMealTime, type PublicUserProfile } from '../../types';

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
};

export function DiscoverView({ profile, incomplete, matches, loading, refreshing, error, onRefresh, onRetry, onEdit, onChooseRestaurant, onSelect }: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const desktop = width >= 1000;
  const columns = width >= 810 ? 2 : 1;
  const [active, setActive] = useState<FilterId[]>([]);
  const location = profile?.dining_location.trim();
  const available = filters.filter(filter => filter.id !== 'spot' || location);
  const activeFilters = active.filter(id => available.some(filter => filter.id === id));
  const canBrowse = !incomplete && !error;
  const items = canBrowse ? matches.filter(match => available.every(filter => !activeFilters.includes(filter.id) || filter.includes(match))) : [];
  const meals = profile?.available_meal_times ?? [];
  const preferencesSummary = meals.length > 0
    ? `${formatMealTime(meals[0])}${meals.length > 1 ? ` +${meals.length - 1}` : ''}`
    : 'Set meal times';

  return <FlatList
    key={columns}
    numColumns={columns}
    style={styles.screen}
    showsVerticalScrollIndicator={false}
    contentContainerStyle={[styles.content, { paddingTop: insets.top + (desktop ? 43 : 8) }, desktop && styles.contentWide]}
    columnWrapperStyle={columns > 1 ? styles.gridRow : undefined}
    data={items}
    keyExtractor={item => item.profile.user_id}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    ListHeaderComponent={<View>
      {!desktop ? <View style={styles.mobileHeader}>
        <CampusBrand />
        {profile ? <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit your profile" style={styles.account}>
          <Avatar name={profile.display_name} uri={profile.profile_photo_url} size={34} />
        </Pressable> : null}
      </View> : null}
      <View style={styles.pageHeading}>
        <Text accessibilityRole="header" style={[styles.pageTitle, desktop && styles.pageTitleWide]}>Food buddies</Text>
        {canBrowse && !loading && items.length > 0 ? <Text style={styles.count}>{items.length} {items.length === 1 ? 'match' : 'matches'}</Text> : null}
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
    </View>}
    ListEmptyComponent={loading ? <ActivityIndicator accessibilityLabel="Loading matches" color={colors.primary} style={styles.loader} /> :
      <View style={styles.empty}>
        <View style={styles.emptyIcon}><Ionicons name={error ? 'wifi-outline' : incomplete ? 'options-outline' : 'people-outline'} size={20} color={colors.textMuted} /></View>
        <View style={styles.emptyBody}>
          <Text style={styles.emptyTitle}>{error ? 'Could not load matches' : incomplete ? 'Set your dining preferences' : activeFilters.length ? 'No matches with these filters' : 'No matches yet'}</Text>
          <Pressable accessibilityRole="button" disabled={refreshing} accessibilityState={{ disabled: refreshing, busy: refreshing }}
            onPress={error ? onRetry : incomplete ? onEdit : activeFilters.length ? () => setActive([]) : onRefresh}
            style={({ pressed }) => [styles.emptyAction, pressed && styles.pressed]}>
            <Text style={styles.emptyActionLabel}>{refreshing ? 'Refreshing…' : error ? 'Try again' : incomplete ? 'Complete profile' : activeFilters.length ? 'Clear filters' : 'Refresh matches'}</Text>
          </Pressable>
        </View>
      </View>}
    renderItem={({ item }) => <CandidateCard item={item} onPress={() => onSelect(item)} />}
  />;
}

function Filter({ label, hint, selected, onPress }: { label: string; hint?: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={hint ?? label} accessibilityState={{ selected }}
    style={({ pressed }) => [styles.filter, selected && styles.filterActive, pressed && styles.pressed]}>
    <Text style={[styles.filterLabel, selected && styles.filterLabelActive]}>{label}</Text>
  </Pressable>;
}

function CandidateCard({ item, onPress }: { item: MatchCandidate; onPress: () => void }) {
  const { profile, sharedMealTimes, sharedFoodPreferences, sameDiningLocation } = item;
  const shared = [...new Set([...sharedMealTimes.map(formatMealTime), ...sharedFoodPreferences, ...(sameDiningLocation ? ['Same spot'] : [])])].slice(0, 4);
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`View ${profile.display_name}'s profile`}
    style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
    <Avatar name={profile.display_name} uri={profile.profile_photo_url} size={46} />
    <View style={styles.personMain}>
      <Text numberOfLines={2} style={styles.personName}>{profile.display_name}{profile.age ? `, ${profile.age}` : ''}</Text>
      {profile.course ? <Text numberOfLines={1} style={styles.muted}>{profile.course}</Text> : null}
      {profile.dining_location?.trim() ? <View style={styles.personLocation}>
        <Ionicons name="location-outline" size={14} color={colors.textMuted} />
        <Text numberOfLines={1} style={[styles.muted, styles.locationText]}>{profile.dining_location}</Text>
      </View> : null}
      {shared.length ? <View style={styles.tags}>{shared.map(value => <Text key={value} style={styles.tag}>{value}</Text>)}</View> : null}
    </View>
    <Ionicons name="chevron-forward" size={16} color={colors.textMuted} style={styles.personArrow} />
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
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  gridRow: { gap: 12 },
  person: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 13, marginBottom: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 15 },
  personMain: { flex: 1, minWidth: 0 },
  personName: { color: colors.text, fontSize: 17, letterSpacing: -0.3, fontWeight: '700' },
  personArrow: { marginTop: 5 },
  personLocation: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  locationText: { flex: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 7 },
  tag: { color: colors.textMuted, backgroundColor: colors.background, fontSize: 11, fontWeight: '600', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 6 },
  loader: { marginTop: 26 },
  pressed: { opacity: 0.73 },
});
