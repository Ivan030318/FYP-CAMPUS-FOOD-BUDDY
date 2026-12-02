import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { getAllOtherUsers } from '../../services/userService';
import { buildMatchList, type MatchCandidate } from '../../services/matchService';
import { getMyRequests } from '../../services/requestService';
import { Avatar } from '../../components/Avatar';
import { Tag } from '../../components/Tag';
import { Button } from '../../components/Button';
import { LoadError } from '../../components/LoadError';
import { colors } from '../../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import type { MatchesStackParamList } from '../../navigation/MainTabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = NativeStackScreenProps<MatchesStackParamList, 'MatchList'>;

export default function MatchListScreen({ navigation }: Props) {
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [mealTimeOnly, setMealTimeOnly] = useState(false);
  const [foodOnly, setFoodOnly] = useState(false);
  const [sameLocationOnly, setSameLocationOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoadError('');
    try {
      const [others, myRequests] = await Promise.all([
        getAllOtherUsers(profile.user_id),
        getMyRequests(profile.user_id),
      ]);
      const unavailableUserIds = myRequests
        .filter((request) => request.status === 'pending' || request.status === 'accepted')
        .map((request) =>
          request.requester_id === profile.user_id ? request.recipient_id : request.requester_id
        );
      setMatches(buildMatchList(profile, others, unavailableUserIds));
    } catch (error: any) {
      setMatches([]);
      setLoadError(error?.message ?? 'Could not load matches. Pull down to try again.');
    }
  }, [profile]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load, retryKey]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const profileIncomplete =
    !profile ||
    profile.food_preferences.length === 0 ||
    profile.available_meal_times.length === 0 ||
    !profile.dining_location.trim();

  const filteredMatches = matches.filter((match) =>
    (!mealTimeOnly || match.sharedMealTimes.length > 0) &&
    (!foodOnly || match.sharedFoodPreferences.length > 0) &&
    (!sameLocationOnly || match.sameDiningLocation)
  );
  const hasFilters = mealTimeOnly || foodOnly || sameLocationOnly;

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (profileIncomplete) {
    return (
      <View style={styles.centered}>
        <View style={styles.setupCard}>
          <Ionicons name="restaurant-outline" size={32} color={colors.primary} style={styles.setupEmoji} />
          <Text style={styles.emptyTitle}>Complete your dining profile</Text>
          <Text style={styles.emptySubtitle}>
            Add your food preferences, meal times and dining spot so we can find compatible buddies.
          </Text>
          <Button
            title="Complete Profile"
            onPress={() => navigation.getParent()?.navigate('ProfileTab', { screen: 'EditProfile' })}
            style={styles.setupButton}
          />
        </View>
      </View>
    );
  }

  if (loadError && matches.length === 0) {
    return <LoadError title="Could not load matches" message={loadError} onRetry={() => setRetryKey((key) => key + 1)} />;
  }

  return (
    <FlatList
      data={filteredMatches}
      keyExtractor={(item) => item.profile.user_id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      ListHeaderComponent={
        <View style={[styles.intro, { paddingTop: insets.top + 14 }]}>
          <View style={styles.refineRow}>
            <View style={styles.titleBlock}><Text style={styles.masthead}>CAMPUS FOOD BUDDY</Text><Text style={styles.pageTitle}>Discover</Text><Text style={styles.resultCount}>Find someone for your next meal.</Text></View>
            <Pressable onPress={() => setShowFilters((visible) => !visible)} style={[styles.refineButton, hasFilters && styles.refineButtonActive]} accessibilityRole="button" accessibilityLabel="Filter matches" accessibilityState={{ expanded: showFilters }}><Ionicons name="options-outline" size={20} color={hasFilters ? '#fff' : colors.text} /></Pressable>
          </View>
          <Pressable style={styles.preferenceStrip} onPress={() => navigation.getParent()?.navigate('ProfileTab', { screen: 'EditProfile' })} accessibilityRole="button" accessibilityLabel="Edit dining preferences">
            <View style={styles.preferenceTop}><Text style={styles.preferenceLabel}>YOUR DINING PREFERENCES</Text><Text style={styles.preferenceEdit}>Edit  ↗</Text></View>
            <View style={styles.preferenceItem}><Ionicons name="location-outline" size={17} color="#E8DDC9" /><Text style={styles.preferenceValue} numberOfLines={1}>{profile?.dining_location || 'Location not set'}</Text></View>
            <View style={styles.preferenceItem}><Ionicons name="time-outline" size={17} color="#E8DDC9" /><Text style={styles.preferenceValue} numberOfLines={1}>{profile?.available_meal_times.join('  ·  ')}</Text></View>
            <View style={styles.preferenceItem}><Ionicons name="restaurant-outline" size={17} color="#E8DDC9" /><Text style={styles.preferenceValue} numberOfLines={1}>{profile?.food_preferences.join('  ·  ')}</Text></View>
          </Pressable>
          {showFilters ? <View style={styles.filterPanel}>
            <View style={styles.filterPanelHeader}><Text style={styles.filterTitle}>Show students with</Text>{hasFilters ? <Pressable onPress={() => { setMealTimeOnly(false); setFoodOnly(false); setSameLocationOnly(false); }}><Text style={styles.clearText}>Clear</Text></Pressable> : null}</View>
            <View style={styles.filterRow}>
              <Tag label="Same meal time" selected={mealTimeOnly} onPress={() => setMealTimeOnly((value) => !value)} />
              <Tag label="Same food" selected={foodOnly} onPress={() => setFoodOnly((value) => !value)} />
              <Tag label="Same spot" selected={sameLocationOnly} onPress={() => setSameLocationOnly((value) => !value)} />
            </View>
          </View> : null}
          <View style={styles.sectionRow}><Text style={styles.sectionLabel}>People</Text><Text style={styles.sectionMeta}>{filteredMatches.length} {filteredMatches.length === 1 ? 'match' : 'matches'}</Text></View>
        </View>
      }
      ListEmptyComponent={
        filteredMatches.length === 0 ? <View style={styles.emptyCard}>
          <Text style={styles.emptyHeading}>No matches yet</Text>
          <Text style={styles.emptyDescription}>{hasFilters ? 'Try changing your filters.' : 'Try updating your meal times or food preferences.'}</Text>
          <Pressable onPress={hasFilters ? () => { setMealTimeOnly(false); setFoodOnly(false); setSameLocationOnly(false); } : () => navigation.getParent()?.navigate('ProfileTab', { screen: 'EditProfile' })} accessibilityRole="button"><Text style={styles.emptyLink}>{hasFilters ? 'Clear filters' : 'Edit preferences'}  →</Text></Pressable>
        </View> : undefined
      }
      renderItem={({ item }) => (
        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate('UserDetail', { candidate: item })}
        >
          <View style={styles.profileTop}><View style={styles.portrait}><Avatar name={item.profile.display_name} uri={item.profile.profile_photo_url} size={110} /></View><View style={styles.matchBadge}><Ionicons name="sparkles" size={12} color={colors.primaryDark} /><Text style={styles.matchBadgeText}>{item.score}% match</Text></View></View>
          <View style={styles.profileContent}><View style={styles.nameRow}><Text style={styles.name} numberOfLines={1}>{item.profile.display_name}{item.profile.age ? `, ${item.profile.age}` : ''}</Text><View style={styles.arrow}><Ionicons name="arrow-forward" size={18} color="#fff" /></View></View>
          {item.profile.course ? <Text style={styles.course} numberOfLines={1}>{item.profile.course}</Text> : null}
          {item.profile.bio ? <Text style={styles.bio} numberOfLines={2}>{item.profile.bio}</Text> : null}
          <View style={styles.locationRow}><Ionicons name="location-outline" size={15} color={colors.primary} /><Text style={styles.location} numberOfLines={1}>{item.profile.dining_location || 'Location not set'}</Text></View>
          <View style={styles.cardFooter}><View style={styles.tagRow}>{item.sharedMealTimes.slice(0, 2).map((t) => <Tag key={t} label={t} selected />)}{item.sharedFoodPreferences.slice(0, 2).map((p) => <Tag key={p} label={p} />)}</View></View></View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: colors.text, marginBottom: 6 },
  emptySubtitle: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  setupCard: { width: '100%', maxWidth: 340, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 24, alignItems: 'center' },
  setupEmoji: { marginBottom: 12 },
  setupButton: { alignSelf: 'stretch', marginTop: 18 },
  list: { padding: 20, paddingBottom: 112, flexGrow: 1, width: '100%', maxWidth: 680, alignSelf: 'center' },
  intro: { paddingBottom: 16 },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 },
  brand: { fontSize: 11, fontWeight: '800', letterSpacing: 2, color: colors.primary },
  sectionRow: { marginTop: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { fontSize: 18, fontWeight: '700', color: colors.text },
  sectionMeta: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  titleBlock: { flex: 1, marginRight: 12 },
  masthead: { fontSize: 10, fontWeight: '700', letterSpacing: 1.1, color: colors.primary, marginBottom: 12 },
  pageTitle: { fontSize: 32, lineHeight: 38, letterSpacing: -1, fontWeight: '700', color: colors.text },
  preferenceStrip: { backgroundColor: '#343C33', borderRadius: 18, marginTop: 24, padding: 20 },
  preferenceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  preferenceLabel: { color: '#D7D8CA', letterSpacing: 1, fontSize: 10, fontWeight: '700' },
  preferenceEdit: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  preferenceItem: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  preferenceValue: { color: '#FFFFFF', fontSize: 14, flex: 1 },
  locationHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  refineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  resultCount: { flexShrink: 1, color: colors.textMuted, fontSize: 13, marginTop: 6 },
  refineButton: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 24, width: 48, height: 48 },
  refineButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  refineText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  refineTextActive: { color: '#fff' },
  filterPanel: { marginTop: 10, padding: 12, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  filterPanelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  filterTitle: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  clearText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap' },
  emptyCard: { alignItems: 'flex-start', borderTopWidth: 1, borderColor: colors.border, paddingVertical: 22, marginTop: 2 },
  emptyLink: { color: colors.primary, fontSize: 13, fontWeight: '700', marginTop: 16 },
  emptyGraphic: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  emptyPlate: { width: 98, height: 98, borderRadius: 49, backgroundColor: '#FFFDF7', borderWidth: 9, borderColor: '#E5DBCB', alignItems: 'center', justifyContent: 'center' },
  emptyPeople: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', position: 'absolute', right: 0, bottom: 1 },
  emptyIllustration: { width: 76, height: 76, borderRadius: 28, backgroundColor: colors.primarySoft, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  emptyHeading: { fontSize: 16, fontWeight: '700', color: colors.text },
  emptyDescription: { color: colors.textMuted, fontSize: 13, lineHeight: 20, marginTop: 7 },
  emptyAction: { marginTop: 18, paddingHorizontal: 22, minWidth: 180 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 25,
    overflow: 'hidden',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  profileTop: { minHeight: 178, backgroundColor: '#E5D7C8', justifyContent: 'center', alignItems: 'center' },
  portrait: { borderWidth: 5, borderColor: 'rgba(255,255,255,0.55)', borderRadius: 70, overflow: 'hidden' },
  profileContent: { padding: 20 },
  matchBadge: { position: 'absolute', top: 14, right: 14, backgroundColor: '#FFFEFB', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 4 },
  matchBadgeText: { color: colors.primaryDark, fontSize: 12, fontWeight: '700' },
  personRow: { flexDirection: 'row', alignItems: 'center' },
  cardBody: { marginLeft: 14, flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { fontSize: 22, fontWeight: '700', color: colors.text, flex: 1, marginRight: 8 },
  arrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  course: { fontSize: 13, color: colors.textMuted, marginTop: 3 },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 6 },
  location: { flex: 1, fontSize: 13, color: colors.textMuted },
  bio: { fontSize: 14, lineHeight: 20, color: colors.text, marginTop: 14 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, marginTop: 16, paddingTop: 14 },
  tagRow: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', marginBottom: -8 },
  scoreText: { fontSize: 12, fontWeight: '600', color: colors.primary, marginLeft: 8 },
});





