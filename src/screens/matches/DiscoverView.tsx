import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { NearbyRestaurants } from '../../components/NearbyRestaurants';
import { colors } from '../../theme/colors';
import type { MatchCandidate } from '../../services/matchService';
import { formatMealTime, type PublicUserProfile } from '../../types';

const filters = [
  { id: 'meals', label: 'Meal time', icon: 'time-outline', includes: (m: MatchCandidate) => m.sharedMealTimes.length > 0 },
  { id: 'food', label: 'Food', icon: 'restaurant-outline', includes: (m: MatchCandidate) => m.sharedFoodPreferences.length > 0 },
  { id: 'spot', label: 'Same spot', icon: 'location-outline', includes: (m: MatchCandidate) => m.sameDiningLocation },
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
  const wide = width >= 860;
  const [active, setActive] = useState<FilterId[]>([]);
  const location = profile?.dining_location.trim();
  const availableFilters = filters.filter(filter => filter.id !== 'spot' || location);
  const activeFilters = active.filter(id => availableFilters.some(filter => filter.id === id));
  const results = matches.filter(match => availableFilters.every(filter => !activeFilters.includes(filter.id) || filter.includes(match)));
  const canBrowse = !incomplete && !error;
  const items = canBrowse ? results : [];
  const preferenceSummary = [profile?.available_meal_times.map(formatMealTime).join(', '), profile?.food_preferences.join(', ')].filter(Boolean).join(' · ');

  const dining = <Pressable accessibilityRole="button" accessibilityLabel="Edit dining preferences" onPress={onEdit} style={({ pressed }) => [styles.dining, wide && styles.diningWide, pressed && styles.pressed]}>
    <View style={styles.diningPin}><Ionicons name={location ? 'location-outline' : 'restaurant-outline'} size={21} color={colors.primary} /></View>
    <View style={styles.diningText}>
      <Text style={styles.smallLabel}>{location ? 'Usual dining spot' : 'Your preferences'}</Text>
      <Text style={styles.diningName} numberOfLines={wide ? 2 : 1}>{location || preferenceSummary || 'Set your meal preferences'}</Text>
      {wide && location && preferenceSummary ? <Text style={styles.diningMeta}>{preferenceSummary}</Text> : null}
    </View>
    <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
  </Pressable>;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: insets.top + 4 }]}>
        <View style={styles.topInner}>
          <View style={styles.wordmarkIcon}><Ionicons name="restaurant" size={16} color="#fff" /></View>
          <Text style={styles.wordmark}>Campus Food Buddy</Text>
          {profile ? <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit your profile" style={styles.account}><Avatar name={profile.display_name} uri={profile.profile_photo_url} size={34} /></Pressable> : null}
        </View>
      </View>
      <View style={[styles.layout, wide && styles.layoutWide]}>
        {wide ? <View style={styles.rail}>{dining}</View> : null}
        <FlatList
          style={styles.feed}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.feedContent}
          data={items}
          keyExtractor={item => item.profile.user_id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          ListHeaderComponent={<View>
            <View style={styles.headingRow}>
              <Text accessibilityRole="header" style={styles.heading}>Discover</Text>
              {profile ? <NearbyRestaurants autoLocate onSelect={onChooseRestaurant} renderTrigger={open => (
                <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Nearby restaurants"
                  style={({ pressed }) => [styles.nearbyButton, pressed && styles.pressed]}>
                  <Ionicons name="map-outline" size={17} color={colors.primary} />
                  <Text style={styles.nearbyLabel}>Nearby restaurants</Text>
                </Pressable>
              )} /> : null}
            </View>
            {!wide ? dining : null}
            {canBrowse ? <View style={styles.filterGroup} accessibilityLabel="Match filters">
              <Filter label="All" selected={activeFilters.length === 0} onPress={() => setActive([])} />
              {availableFilters.map(filter => <Filter key={filter.id} label={filter.label} description={filter.id === 'meals' ? 'Same meal time' : filter.id === 'food' ? 'Same food preference' : undefined} icon={filter.icon} selected={activeFilters.includes(filter.id)} onPress={() => setActive(current => current.includes(filter.id) ? current.filter(id => id !== filter.id) : [...current, filter.id])} />)}
            </View> : null}
            {canBrowse && !loading ? <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>People</Text><Text style={styles.smallLabel}>{items.length} {items.length === 1 ? 'match' : 'matches'}</Text></View> : null}
          </View>}
          ListEmptyComponent={loading ? <ActivityIndicator accessibilityLabel="Loading matches" color={colors.primary} style={styles.loader} /> : <View style={styles.empty}>
            <Text style={styles.sectionTitle}>{incomplete ? 'Finish your dining profile' : error ? 'Could not load matches' : 'No matches yet'}</Text>
            <Text style={styles.emptyText}>{incomplete ? 'Add your meal times and food preferences.' : error ? 'Check your connection and try again.' : activeFilters.length ? 'Clear filters to see all matches.' : 'Try changing your meal times or food preferences.'}</Text>
            <Pressable accessibilityRole="button" onPress={incomplete ? onEdit : error ? onRetry : activeFilters.length ? () => setActive([]) : onEdit} style={styles.emptyAction}>
              <Text style={styles.link}>{incomplete ? 'Complete profile' : error ? 'Try again' : activeFilters.length ? 'Clear filters' : 'Edit preferences'}</Text>
              <Ionicons name="arrow-forward" size={16} color={colors.primary} />
            </Pressable>
          </View>}
          renderItem={({ item }) => <CandidateRow item={item} onPress={() => onSelect(item)} />}
        />
      </View>
    </View>
  );
}

function Filter({ label, description, icon, selected, onPress }: { label: string; description?: string; icon?: typeof filters[number]['icon']; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={description ?? label} accessibilityState={{ selected }} style={[styles.filter, selected && styles.filterActive]}>
    {icon ? <Ionicons name={icon} size={14} color={selected ? '#fff' : colors.textMuted} /> : null}
    <Text style={[styles.filterLabel, selected && styles.filterLabelActive]}>{label}</Text>
  </Pressable>;
}

function CandidateRow({ item, onPress }: { item: MatchCandidate; onPress: () => void }) {
  const { profile, sharedMealTimes, sharedFoodPreferences, sameDiningLocation } = item;
  const shared = [...sharedMealTimes.map(formatMealTime), ...sharedFoodPreferences].slice(0, 3);
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`View ${profile.display_name}'s profile`} style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
    <Avatar name={profile.display_name} uri={profile.profile_photo_url} size={58} />
    <View style={styles.personMain}>
      <Text style={styles.personName} numberOfLines={2}>{profile.display_name}{profile.age ? `, ${profile.age}` : ''}</Text>
      {profile.course ? <Text style={styles.diningMeta} numberOfLines={1}>{profile.course}</Text> : null}
      {profile.dining_location ? <View style={styles.personLocation}><Ionicons name="location-outline" size={14} color={colors.textMuted} /><Text style={styles.personLocationText} numberOfLines={1}>{profile.dining_location}</Text></View> : null}
      {shared.length || sameDiningLocation ? <View style={styles.shared}>
        {shared.map(value => <Text key={value} style={styles.sharedTag}>{value}</Text>)}
        {sameDiningLocation ? <Text style={styles.sharedTag}>Same spot</Text> : null}
      </View> : null}
    </View>
    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topBar: { borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  topInner: { width: '100%', maxWidth: 1040, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingHorizontal: 20, gap: 10 },
  wordmarkIcon: { width: 31, height: 31, borderRadius: 9, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  wordmark: { color: colors.text, fontWeight: '700', fontSize: 15, flex: 1 },
  account: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  layout: { flex: 1, width: '100%', maxWidth: 1040, alignSelf: 'center' },
  layoutWide: { flexDirection: 'row' },
  rail: { width: 282, paddingLeft: 20, paddingRight: 16, paddingTop: 29 },
  feed: { flex: 1, minWidth: 0 },
  feedContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 30 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  heading: { color: colors.text, fontSize: 34, lineHeight: 41, letterSpacing: -1.2, fontWeight: '800' },
  nearbyButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, maxWidth: '100%', paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  nearbyLabel: { flexShrink: 1, color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
  dining: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12 },
  diningWide: { alignItems: 'flex-start', padding: 14 },
  diningPin: { width: 38, height: 38, borderRadius: 9, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  diningText: { flex: 1, minWidth: 0 },
  smallLabel: { fontSize: 12, color: colors.textMuted },
  diningName: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 2 },
  diningMeta: { fontSize: 13, lineHeight: 19, color: colors.textMuted, marginTop: 3 },
  filterGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 16, marginBottom: 19 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  filterActive: { backgroundColor: colors.text, borderColor: colors.text },
  filterLabel: { fontSize: 12, fontWeight: '600', color: colors.text },
  filterLabelActive: { color: '#fff' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10, borderBottomWidth: 1, borderColor: colors.border },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  empty: { marginTop: 12, paddingVertical: 16 },
  emptyText: { fontSize: 14, color: colors.textMuted, marginTop: 5, lineHeight: 21 },
  emptyAction: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
  link: { fontSize: 14, fontWeight: '700', color: colors.primary },
  loader: { marginTop: 28 },
  person: { flexDirection: 'row', alignItems: 'flex-start', gap: 13, paddingVertical: 17, borderBottomWidth: 1, borderColor: colors.border },
  personMain: { flex: 1, minWidth: 0 },
  personName: { color: colors.text, fontSize: 18, fontWeight: '700' },
  personLocation: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  personLocationText: { flex: 1, color: colors.textMuted, fontSize: 13 },
  shared: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 9 },
  sharedTag: { color: colors.success, backgroundColor: colors.secondarySoft, fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 5 },
  pressed: { opacity: 0.7 },
});
