import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { firestore } from '../config/firebase';
import { watchDiningStats, type DiningStats } from '../services/diningService';
import { colors } from '../theme/colors';
import { ink, rule, serif } from '../theme/people';

export function DiningBadges({ uid, light = false, hideEmpty = false, style, summary = false }: {
  uid: string; light?: boolean; hideEmpty?: boolean; style?: StyleProp<ViewStyle>; summary?: boolean;
}) {
  const [data, setData] = useState<{ uid: string; stats: DiningStats | null }>();
  useEffect(() => watchDiningStats(firestore, uid, stats => setData({ uid, stats })), [uid]);
  const stats = data?.uid === uid ? data.stats : null;
  if (!stats || (hideEmpty && !stats.meals && !stats.ratings)) return null;
  if (summary) return <View style={[styles.summary, style]}>
    <View style={styles.stat} accessible>
      <Text style={styles.number}>{stats.meals}</Text>
      <Text style={styles.caption}>{stats.meals === 1 ? 'Meal' : 'Meals'}</Text>
    </View>
    <View style={styles.divider} />
    <View style={styles.stat} accessible>
      <Text style={styles.number}>{stats.ratings ? (stats.stars / stats.ratings).toFixed(1) : '—'}</Text>
      <Text style={styles.caption}>{stats.ratings ? `Rating (${stats.ratings})` : 'Not rated yet'}</Text>
    </View>
  </View>;
  const tint = light ? colors.card : colors.textMuted;
  return <View style={[styles.row, style]}>
    <View style={styles.badge}>
      <Ionicons name="restaurant-outline" size={15} color={tint} />
      <Text style={[styles.label, { color: tint }]}>{stats.meals} {stats.meals === 1 ? 'meal' : 'meals'} completed</Text>
    </View>
    {stats.ratings || !hideEmpty ? <View style={styles.badge}>
      <Ionicons name={stats.ratings ? 'star' : 'star-outline'} size={15} color={light ? colors.highlight : colors.warning} />
      <Text style={[styles.label, { color: tint }]}>{stats.ratings ? `${(stats.stars / stats.ratings).toFixed(1)} (${stats.ratings})` : 'Not rated yet'}</Text>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', alignSelf: 'center', width: '100%', maxWidth: 310, alignItems: 'center', paddingVertical: 20 },
  stat: { flex: 1, alignItems: 'center', gap: 3 },
  number: { color: ink, fontFamily: serif, fontSize: 26 },
  divider: { width: 1, height: 32, backgroundColor: rule },
  caption: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 5 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  label: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
});
