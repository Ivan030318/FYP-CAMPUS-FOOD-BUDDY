import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

export function Notice({ message, tone = 'success', style }: {
  message: string;
  tone?: 'success' | 'error' | 'info';
  style?: StyleProp<ViewStyle>;
}) {
  const error = tone === 'error';
  const info = tone === 'info';
  const ink = error ? colors.danger : info ? colors.primaryDark : colors.success;
  return (
    <View accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion={error ? 'assertive' : 'polite'} style={[styles.notice, { backgroundColor: error ? colors.dangerSoft : info ? colors.primarySoft : colors.secondarySoft }, style]}>
      <Ionicons name={error ? 'alert-circle-outline' : info ? 'information-circle-outline' : 'checkmark-circle-outline'} color={ink} size={20} />
      <Text style={[styles.text, { color: ink }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  text: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: '600' },
});
