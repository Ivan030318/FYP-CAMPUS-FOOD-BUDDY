import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { firestore } from '../config/firebase';
import { watchDiningStats, type DiningStats } from '../services/diningService';
import { colors } from '../theme/colors';

export function DiningBadges({ uid, light = false, hideEmpty = false, style }: { uid: string; light?: boolean; hideEmpty?: boolean; style?: StyleProp<ViewStyle> }) {
  const [data, setData] = useState<{ uid: string; stats: DiningStats | null }>();
  useEffect(() => watchDiningStats(firestore, uid, stats => setData({ uid, stats })), [uid]);
  const stats = data?.uid === uid ? data.stats : null;
  if (!stats || (hideEmpty && !stats.meals && !stats.ratings)) return null;
  const ink = light ? colors.card : colors.textMuted;
  return <View style={[styles.row, style]}>
    <View style={styles.badge}>
      <Ionicons name="restaurant-outline" size={15} color={ink} />
      <Text style={[styles.label, { color: ink }]}>{stats.meals} {stats.meals === 1 ? 'meal' : 'meals'} completed</Text>
    </View>
    {stats.ratings || !hideEmpty ? <View style={styles.badge}>
      <Ionicons name={stats.ratings ? 'star' : 'star-outline'} size={15} color={light ? colors.highlight : colors.warning} />
      <Text style={[styles.label, { color: ink }]}>{stats.ratings ? `${(stats.stars / stats.ratings).toFixed(1)} (${stats.ratings})` : 'Not rated yet'}</Text>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 5 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  label: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
});
