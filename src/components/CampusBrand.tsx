import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';

export function CampusBrand({ reversed = false, stacked = false }: { reversed?: boolean; stacked?: boolean }) {
  return <View style={styles.brand}>
    <View style={[styles.mark, reversed && styles.markReversed]}>
      <Ionicons name="restaurant" size={18} color={reversed ? colors.navy : colors.card} />
    </View>
    <Text numberOfLines={stacked ? 2 : 1} style={[styles.wordmark, reversed && styles.wordmarkReversed]}>{stacked ? 'Campus\nFood Buddy' : 'Campus Food Buddy'}</Text>
  </View>;
}

// An overhead place setting, drawn as native views so it scales without an image download.
export function TableGraphic({ compact = false }: { compact?: boolean }) {
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    pointerEvents="none" style={[styles.art, compact && styles.artCompact]}>
    <View style={styles.orbit} />
    <View style={styles.orbitInner} />
    <View style={styles.cup}><View style={styles.cupInner} /></View>
    <View style={styles.napkin} />
    <View style={styles.plate}>
      <View style={styles.plateLine}><Ionicons name="restaurant-outline" size={36} color={colors.primaryDark} /></View>
    </View>
    <View style={styles.spark}><Ionicons name="sparkles" size={19} color={colors.navy} /></View>
  </View>;
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, minWidth: 0 },
  mark: { width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  markReversed: { backgroundColor: colors.mint },
  wordmark: { flexShrink: 1, fontSize: 15, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  wordmarkReversed: { color: colors.card },
  art: { width: 230, height: 220 },
  artCompact: { transform: [{ scale: 0.68 }], transformOrigin: 'right bottom' },
  orbit: { position: 'absolute', width: 214, height: 214, right: 4, top: 3, borderRadius: 107, borderWidth: 1, borderColor: '#FFFFFF44' },
  orbitInner: { position: 'absolute', width: 178, height: 178, right: 22, top: 21, borderRadius: 89, borderWidth: 1, borderColor: '#FFFFFF33' },
  napkin: { position: 'absolute', width: 118, height: 132, borderRadius: 14, backgroundColor: colors.mint, top: 72, right: 40, transform: [{ rotate: '-16deg' }] },
  plate: { position: 'absolute', width: 128, height: 128, borderRadius: 64, backgroundColor: colors.card, right: 48, top: 51, alignItems: 'center', justifyContent: 'center' },
  plateLine: { width: 96, height: 96, borderWidth: 1, borderRadius: 48, borderColor: '#B8C4FF', backgroundColor: '#F0F3FF', alignItems: 'center', justifyContent: 'center' },
  cup: { position: 'absolute', width: 46, height: 46, borderRadius: 23, right: 16, top: 29, backgroundColor: colors.highlight, justifyContent: 'center', alignItems: 'center' },
  cupInner: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: '#565327' },
  spark: { position: 'absolute', width: 37, height: 37, top: 141, right: 12, borderRadius: 11, backgroundColor: colors.highlight, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '12deg' }] },
});
