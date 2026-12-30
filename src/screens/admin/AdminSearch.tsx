import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors } from '../../theme/colors';

export function AdminSearch({ value, onChange, count, total }: {
  value: string; onChange: (text: string) => void; count: number; total: number;
}) {
  return <View style={styles.container}>
    <View style={styles.inputRow}>
      <Feather name="search" size={18} color={colors.textMuted} />
      <TextInput accessibilityLabel="Search by name, ID or reason" placeholder="Name, ID or reason"
        placeholderTextColor={colors.textMuted} autoCorrect={false} autoCapitalize="none"
        returnKeyType="search" value={value} onChangeText={onChange} style={styles.input} />
      {value.length > 0 ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search"
        style={styles.clear} onPress={() => onChange('')}>
        <Feather name="x" size={18} color={colors.textMuted} />
      </Pressable> : null}
    </View>
    {value.trim() ? <Text accessibilityLiveRegion="polite" style={styles.results}>
      {count} of {total} {total === 1 ? 'result' : 'results'}
    </Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { marginTop: 14 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card,
    borderRadius: 14, paddingLeft: 14, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, minWidth: 0, minHeight: 46, fontSize: 15, color: colors.text },
  clear: { alignItems: 'center', justifyContent: 'center', width: 46, height: 46 },
  results: { color: colors.textMuted, fontSize: 13, marginTop: 9, fontWeight: '600' },
});
