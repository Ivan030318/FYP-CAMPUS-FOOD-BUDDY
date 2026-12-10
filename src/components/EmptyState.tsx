import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { colors } from '../theme/colors';

export function EmptyState({ icon, title, message, action }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.card}>
      <View style={styles.icon}><Ionicons name={icon} size={24} color={colors.primary} /></View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {action ? <Button title={action.label} onPress={action.onPress} variant="outline" style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: 6, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 20, paddingVertical: 24 },
  icon: { width: 48, height: 48, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { color: colors.text, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  message: { color: colors.textMuted, textAlign: 'center', fontSize: 13, lineHeight: 19, maxWidth: 280 },
  action: { marginTop: 6, minHeight: 44, paddingVertical: 8 },
});
