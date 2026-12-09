import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { CampusBrand, TableGraphic } from '../../components/CampusBrand';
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
  const meals = profile?.available_meal_times.map(formatMealTime).join(', ');

  return <FlatList
    key={columns}
    numColumns={columns}
    style={styles.screen}
    showsVerticalScrollIndicator={false}
    contentContainerStyle={[styles.content, { paddingTop: insets.top + (desktop ? 28 : 10) }]}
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
      <View style={[styles.hero, desktop && styles.heroWide]}>
        <View style={[styles.heroArt, desktop && styles.heroArtWide, width < 365 && styles.heroArtSmall]}><TableGraphic compact={!desktop} /></View>
        <View style={styles.heroText}>
          <Text accessibilityRole="header" style={[styles.heroTitle, desktop && styles.heroTitleWide]}>Find your food buddy</Text>
          <Text style={styles.heroSubtitle}>Meet someone to eat with on campus.</Text>
          {profile ? <NearbyRestaurants autoLocate onSelect={onChooseRestaurant} renderTrigger={open => (
            <Pressable onPress={open} accessibilityRole="button" style={({ pressed }) => [styles.mapButton, pressed && styles.pressed]}>
              <Ionicons name="map-outline" size={18} color={colors.navy} />
              <Text style={styles.mapLabel}>Nearby restaurants</Text>
              <Ionicons name="arrow-forward" size={15} color={colors.navy} />
            </Pressable>
          )} /> : null}
        </View>
      </View>
      {profile ? <Pressable accessibilityRole="button" accessibilityLabel="Edit dining preferences" onPress={onEdit}
        style={({ pressed }) => [styles.preferences, pressed && styles.pressed]}>
        <View style={styles.preferencesIcon}><Ionicons name="options-outline" size={20} color={colors.primary} /></View>
        <View style={styles.preferenceText}>
          <Text style={styles.preferenceTitle}>Dining preferences</Text>
          <Text numberOfLines={1} style={styles.muted}>{[location, meals].filter(Boolean).join(' · ') || 'Choose your meal times and food'}</Text>
        </View>
        <Text style={styles.edit}>Edit</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.primary} />
      </Pressable> : null}
      {canBrowse ? <>
        <View style={styles.sectionHead}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Food buddies</Text>
          {!loading ? <Text style={styles.count}>{items.length} {items.length === 1 ? 'match' : 'matches'}</Text> : null}
        </View>
        <View style={styles.filterGroup} accessibilityLabel="Match filters">
          <Filter label="All" selected={activeFilters.length === 0} onPress={() => setActive([])} />
          {available.map(filter => <Filter key={filter.id} label={filter.label} hint={filter.hint}
            selected={activeFilters.includes(filter.id)} onPress={() => setActive(current => current.includes(filter.id)
              ? current.filter(id => id !== filter.id) : [...current, filter.id])} />)}
        </View>
      </> : null}
    </View>}
    ListEmptyComponent={loading ? <ActivityIndicator accessibilityLabel="Loading matches" color={colors.primary} style={styles.loader} /> : <View style={styles.empty}>
      <View style={styles.preferencesIcon}><Ionicons name={error ? 'wifi-outline' : 'people-outline'} size={22} color={colors.primary} /></View>
      <Text style={styles.emptyTitle}>{incomplete ? 'Finish your dining profile' : error ? 'Could not load matches' : activeFilters.length ? 'No matches for these filters' : 'No matches yet'}</Text>
      <Pressable accessibilityRole="button" onPress={incomplete ? onEdit : error ? onRetry : activeFilters.length ? () => setActive([]) : onEdit} style={styles.emptyAction}>
        <Text style={styles.edit}>{incomplete ? 'Complete profile' : error ? 'Try again' : activeFilters.length ? 'Clear filters' : 'Edit preferences'}</Text>
        <Ionicons name="arrow-forward" size={15} color={colors.primary} />
      </Pressable>
    </View>}
    renderItem={({ item }) => <CandidateCard item={item} onPress={() => onSelect(item)} />}
  />;
}

function Filter({ label, hint, selected, onPress }: { label: string; hint?: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={hint ?? label} accessibilityState={{ selected }}
    style={[styles.filter, selected && styles.filterActive]}>
    {selected ? <Ionicons name="checkmark" size={14} color={colors.primaryDark} /> : null}
    <Text style={[styles.filterLabel, selected && styles.filterLabelActive]}>{label}</Text>
  </Pressable>;
}

function CandidateCard({ item, onPress }: { item: MatchCandidate; onPress: () => void }) {
  const { profile, sharedMealTimes, sharedFoodPreferences, sameDiningLocation } = item;
  const shared = [...new Set([...sharedMealTimes.map(formatMealTime), ...sharedFoodPreferences, ...(sameDiningLocation ? ['Same spot'] : [])])].slice(0, 4);
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`View ${profile.display_name}'s profile`}
    style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
    <View style={styles.personHeader}>
      <Avatar name={profile.display_name} uri={profile.profile_photo_url} size={52} />
      <View style={styles.personMain}>
        <Text numberOfLines={2} style={styles.personName}>{profile.display_name}{profile.age ? `, ${profile.age}` : ''}</Text>
        {profile.course ? <Text numberOfLines={1} style={styles.muted}>{profile.course}</Text> : null}
      </View>
      <View style={styles.personArrow}><Ionicons name="arrow-up-outline" size={17} color={colors.primary} style={styles.arrowIcon} /></View>
    </View>
    {profile.dining_location ? <View style={styles.personLocation}>
      <Ionicons name="location-outline" size={15} color={colors.textMuted} /><Text numberOfLines={1} style={[styles.muted, styles.locationText]}>{profile.dining_location}</Text>
    </View> : null}
    {shared.length ? <View style={styles.tags}>{shared.map(value => <Text key={value} style={styles.tag}>{value}</Text>)}</View> : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: 1216, alignSelf: 'center', paddingHorizontal: 18, paddingBottom: 30 },
  mobileHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, minHeight: 49, marginBottom: 8 },
  account: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  hero: { minHeight: 208, justifyContent: 'center', backgroundColor: colors.hero, borderRadius: 22, overflow: 'hidden', paddingHorizontal: 20, paddingVertical: 22 },
  heroWide: { minHeight: 246, paddingHorizontal: 37, paddingVertical: 32 },
  heroArt: { position: 'absolute', bottom: -28, right: -25 },
  heroArtWide: { bottom: 12, right: 36 },
  heroArtSmall: { bottom: -46, right: -42, opacity: 0.75 },
  heroText: { alignItems: 'flex-start', width: '100%' },
  heroTitle: { maxWidth: '83%', color: colors.card, fontSize: 34, lineHeight: 37, fontWeight: '800', letterSpacing: -1.5 },
  heroTitleWide: { maxWidth: '70%', fontSize: 49, lineHeight: 54, letterSpacing: -2.2 },
  heroSubtitle: { maxWidth: '78%', marginTop: 8, color: colors.heroInk, fontSize: 14, lineHeight: 20 },
  mapButton: { marginTop: 16, flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.highlight },
  mapLabel: { color: colors.navy, fontWeight: '800', fontSize: 13, flexShrink: 1 },
  preferences: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, marginTop: 13, borderRadius: 15, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  preferencesIcon: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, borderRadius: 11 },
  preferenceText: { flex: 1, minWidth: 0 },
  preferenceTitle: { color: colors.text, fontWeight: '800', fontSize: 14 },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  edit: { fontSize: 13, fontWeight: '800', color: colors.primaryDark },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6, marginTop: 24 },
  sectionTitle: { color: colors.text, fontSize: 24, letterSpacing: -0.7, fontWeight: '800' },
  count: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  filterGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 12 },
  filter: { minHeight: 40, borderRadius: 10, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
  filterActive: { backgroundColor: colors.primarySoft, borderColor: '#BCC8FA' },
  filterLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  filterLabelActive: { color: colors.primaryDark, fontWeight: '800' },
  gridRow: { gap: 12 },
  person: { flex: 1, minWidth: 0, gap: 10, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.card },
  personHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  personMain: { flex: 1, minWidth: 0 },
  personName: { color: colors.text, fontSize: 18, letterSpacing: -0.4, fontWeight: '800' },
  personArrow: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  arrowIcon: { transform: [{ rotate: '45deg' }] },
  personLocation: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  locationText: { flex: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tag: { color: colors.success, backgroundColor: colors.secondarySoft, fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  empty: { alignItems: 'center', gap: 8, marginTop: 6, padding: 23, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyAction: { flexDirection: 'row', minHeight: 38, alignItems: 'center', gap: 6 },
  loader: { marginTop: 26 },
  pressed: { opacity: 0.73 },
});
