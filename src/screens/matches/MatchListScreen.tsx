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
          <View style={styles.brandRow}><Text style={styles.brand}>FOOD BUDDY</Text><Ionicons name="restaurant" size={16} color={colors.primary} /></View>
          <View style={styles.refineRow}>
            <View style={styles.titleBlock}><Text style={styles.pageTitle}>Discover</Text><Text style={styles.resultCount} numberOfLines={1}>{profile?.dining_location || 'Find your next meal buddy'}</Text></View>
          </View>
          <View style={styles.sectionRow}><View><Text style={styles.sectionLabel}>People to meet</Text><Text style={styles.sectionMeta}>{filteredMatches.length} {filteredMatches.length === 1 ? 'match' : 'matches'} found</Text></View>
            <Pressable onPress={() => setShowFilters((visible) => !visible)} style={[styles.refineButton, hasFilters && styles.refineButtonActive]} accessibilityRole="button" accessibilityLabel="Filter matches" accessibilityState={{ expanded: showFilters }}>
              <Ionicons name="options-outline" size={18} color={hasFilters ? '#fff' : colors.text} /><Text style={[styles.refineText, hasFilters && styles.refineTextActive]}>Filters{hasFilters ? ' •' : ''}</Text>
            </Pressable>
          </View>
          {showFilters ? <View style={styles.filterPanel}>
            <View style={styles.filterPanelHeader}><Text style={styles.filterTitle}>Show students with</Text>{hasFilters ? <Pressable onPress={() => { setMealTimeOnly(false); setFoodOnly(false); setSameLocationOnly(false); }}><Text style={styles.clearText}>Clear</Text></Pressable> : null}</View>
            <View style={styles.filterRow}>
              <Tag label="Same meal time" selected={mealTimeOnly} onPress={() => setMealTimeOnly((value) => !value)} />
              <Tag label="Same food" selected={foodOnly} onPress={() => setFoodOnly((value) => !value)} />
              <Tag label="Same spot" selected={sameLocationOnly} onPress={() => setSameLocationOnly((value) => !value)} />
            </View>
          </View> : null}
        </View>
      }
      ListEmptyComponent={
        filteredMatches.length === 0 ? <View style={styles.emptyCard}>
          <View style={styles.emptyIllustration}><Ionicons name="cafe-outline" size={38} color={colors.primary} /></View>
          <Text style={styles.emptyHeading}>{hasFilters ? 'No matches with these filters' : 'No matches just yet'}</Text>
          <Text style={styles.emptyDescription}>{hasFilters ? 'Try clearing your filters to see more people.' : 'Adjust your meal times or preferences to help us find a good fit.'}</Text>
          {hasFilters ? <Button title="Clear filters" variant="outline" onPress={() => { setMealTimeOnly(false); setFoodOnly(false); setSameLocationOnly(false); }} style={styles.emptyAction} /> : <Button title="Edit dining profile" variant="outline" onPress={() => navigation.getParent()?.navigate('ProfileTab', { screen: 'EditProfile' })} style={styles.emptyAction} />}
        </View> : undefined
      }
      renderItem={({ item }) => (
        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate('UserDetail', { candidate: item })}
        >
          <View style={styles.personRow}>
            <Avatar name={item.profile.display_name} uri={item.profile.profile_photo_url} size={64} />
            <View style={styles.cardBody}>
              <View style={styles.nameRow}><Text style={styles.name} numberOfLines={1}>{item.profile.display_name}{item.profile.age ? `, ${item.profile.age}` : ''}</Text><Ionicons name="chevron-forward" size={18} color={colors.textMuted} /></View>
              {item.profile.course ? <Text style={styles.course} numberOfLines={1}>{item.profile.course}</Text> : null}
              <View style={styles.locationRow}><Ionicons name="location-outline" size={14} color={colors.primary} /><Text style={styles.location} numberOfLines={1}>{item.profile.dining_location || 'Location not set'}</Text></View>
            </View>
          </View>
          {item.profile.bio ? <Text style={styles.bio} numberOfLines={2}>{item.profile.bio}</Text> : null}
          <View style={styles.cardFooter}><View style={styles.tagRow}>{item.sharedMealTimes.slice(0, 1).map((t) => <Tag key={t} label={t} selected />)}{item.sharedFoodPreferences.slice(0, 1).map((p) => <Tag key={p} label={p} />)}</View><Text style={styles.scoreText}>View profile  ↗</Text></View>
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
  sectionRow: { marginTop: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { fontSize: 18, fontWeight: '700', color: colors.text },
  sectionMeta: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  titleBlock: { flex: 1, marginRight: 12 },
  pageTitle: { fontSize: 36, lineHeight: 42, letterSpacing: -1.5, fontWeight: '700', color: colors.text },
  refineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  resultCount: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  refineButton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 14, minHeight: 40 },
  refineButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  refineText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  refineTextActive: { color: '#fff' },
  filterPanel: { marginTop: 10, padding: 12, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  filterPanelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  filterTitle: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  clearText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap' },
  emptyCard: { alignItems: 'center', backgroundColor: colors.card, borderRadius: 24, paddingHorizontal: 24, paddingVertical: 42, marginTop: 4, borderWidth: 1, borderColor: colors.border },
  emptyIllustration: { width: 76, height: 76, borderRadius: 28, backgroundColor: colors.primarySoft, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  emptyHeading: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center' },
  emptyDescription: { color: colors.textMuted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 7, maxWidth: 280 },
  emptyAction: { marginTop: 18, paddingHorizontal: 22, minWidth: 180 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  personRow: { flexDirection: 'row', alignItems: 'center' },
  cardBody: { marginLeft: 14, flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { fontSize: 18, fontWeight: '700', color: colors.text, flex: 1, marginRight: 8 },
  course: { fontSize: 13, color: colors.textMuted, marginTop: 3 },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 },
  location: { flex: 1, fontSize: 12, color: colors.textMuted },
  bio: { fontSize: 14, lineHeight: 20, color: colors.text, marginTop: 14 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, marginTop: 16, paddingTop: 14 },
  tagRow: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', marginBottom: -8 },
  scoreText: { fontSize: 12, fontWeight: '600', color: colors.primary, marginLeft: 8 },
});

