import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../theme/colors';

// Synthetic data: scryptSync('Example-only-FYP!', salt, 32, { N: 16384, r: 8, p: 1 }).
const sampleAccounts = [
  { name: 'Demo Student 01', email: 'student01@example.com', salt: 'demo-student-01-7bf2', hash: 'I25ldPSMSQUG7WeKZjF0rgJpIq7F/t1asDXAshBWyCI=' },
  { name: 'Demo Student 02', email: 'student02@example.com', salt: 'demo-student-02-9a6c', hash: 'DAf2IjMINqhQTPkFPvwEFznbl0dl9ckwsbkVhdLBIT4=' },
];

function SampleAccountCard({ account }: { account: (typeof sampleAccounts)[number] }) {
  const [visible, setVisible] = useState(false);
  const action = visible ? 'Hide hash' : 'Show hash';

  return (
    <View style={styles.card}>
      <Text style={styles.name}>{account.name}</Text>
      <Text style={styles.secondary}>{account.email}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${action} for ${account.name}`}
        accessibilityState={{ expanded: visible }}
        onPress={() => setVisible((shown) => !shown)}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <Text style={styles.actionText}>{action}</Text>
      </Pressable>
      {visible && (
        <View style={styles.details}>
          <Text style={styles.label}>Password hash (Base64)</Text>
          <Text selectable style={styles.value}>{account.hash}</Text>
          <Text style={[styles.label, styles.saltLabel]}>Demo salt</Text>
          <Text selectable style={styles.value}>{account.salt}</Text>
        </View>
      )}
    </View>
  );
}

export default function AdminHashDemoScreen() {
  const { bottom } = useSafeAreaInsets();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.container, { paddingBottom: 24 + bottom }]}>
      <Text accessibilityRole="header" style={styles.title}>Sample accounts</Text>
      <Text style={styles.secondary}>
        Demo only. These hashes use standard scrypt with the same sample password and different salts.
        No user data is loaded from Firebase.
      </Text>
      {sampleAccounts.map((account) => <SampleAccountCard key={account.email} account={account} />)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 24 },
  title: { color: colors.text, fontSize: 26, fontWeight: '700', marginBottom: 8 },
  secondary: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, marginTop: 16 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 3 },
  action: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: 10, marginTop: 12, backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.7 },
  actionText: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
  details: { marginTop: 12, padding: 12, backgroundColor: colors.surface, borderRadius: 10 },
  label: { color: colors.text, fontSize: 13, fontWeight: '600' },
  saltLabel: { marginTop: 10 },
  value: { color: colors.text, fontSize: 12, lineHeight: 19, marginTop: 3, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) },
});
