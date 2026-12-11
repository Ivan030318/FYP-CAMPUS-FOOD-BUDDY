import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { firestore } from '../../config/firebase';
import { watchDiningHistory, type MealResult } from '../../services/diningService';
import { getUsersByIds } from '../../services/userService';
import { colors } from '../../theme/colors';
import { LoadError } from '../../components/LoadError';
import { ScreenHeading } from '../../components/ScreenHeading';
import { EmptyState } from '../../components/EmptyState';
import { RateMeal } from '../../components/RateMeal';
import type { PublicUserProfile } from '../../types';

export default function DiningHistoryScreen() {
  const { firebaseUser, profile } = useAuth();
  const uid = firebaseUser?.uid;
  const [meals, setMeals] = useState<MealResult[]>([]);
  const [users, setUsers] = useState<Record<string, PublicUserProfile>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!uid) return;
    setError(false);
    setLoading(true);
    return watchDiningHistory(firestore, uid, rows => { setMeals(rows); setLoading(false); }, () => { setError(true); setLoading(false); });
  }, [uid, retry]);

  useEffect(() => {
    const ids = [...new Set(meals.flatMap(meal => meal.participants.filter(member => member !== uid)))];
    let current = true;
    if (ids.length) void getUsersByIds(ids).then(result => { if (current) setUsers(result); });
    return () => { current = false; };
  }, [meals, uid]);

  if (loading || !uid) return <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>;
  if (error) return <LoadError title="Could not load dining history" onRetry={() => setRetry(value => value + 1)} />;

  return <FlatList data={meals} keyExtractor={item => item.id} contentContainerStyle={styles.list}
    ListHeaderComponent={<View style={styles.heading}><ScreenHeading title="Dining history" icon="restaurant-outline" /></View>}
    ListEmptyComponent={<EmptyState icon="restaurant-outline" title="No completed meals yet" message="Meals appear here after both buddies confirm in chat." />}
    renderItem={({ item }) => {
      const buddyId = item.participants.find(member => member !== uid);
      const buddy = buddyId ? users[buddyId]?.display_name ?? 'your buddy' : 'your buddy';
      const timestamp = item.completed_at?.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      return <View style={styles.card}>
        <Text style={styles.restaurant}>{item.restaurant}</Text>
        <Text style={styles.note}>With {buddy}{timestamp ? ` · ${timestamp}` : ''}</Text>
        {!buddyId || profile?.blocked_users.includes(buddyId) ? null : <RateMeal meal={item} uid={uid} buddyName={buddy} />}
      </View>;
    }} />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: 18, paddingBottom: 28 },
  heading: { paddingBottom: 16 },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 14, marginBottom: 10, gap: 6 },
  restaurant: { fontSize: 17, fontWeight: '800', color: colors.text },
  note: { fontSize: 13, color: colors.textMuted, paddingBottom: 4 },
});
