import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
export function ScreenHeading({ title, icon, right }: { title: string; icon: Icon; right?: React.ReactNode }) {
  return <View style={styles.heading}>
    <View style={styles.copy}>
      <View style={styles.icon}><Ionicons name={icon} size={20} color={colors.primary} /></View>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    </View>
    {right}
  </View>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 55 },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1, minWidth: 0 },
  icon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 32, fontWeight: '800', letterSpacing: -1.3, flexShrink: 1 },
});
