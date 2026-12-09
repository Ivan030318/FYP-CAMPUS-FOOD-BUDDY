import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { CampusBrand, TableGraphic } from './CampusBrand';

export function AuthFrame({ mode, children }: { mode: 'login' | 'register'; children: React.ReactNode }) {
  const wide = useWindowDimensions().width >= 800;
  const insets = useSafeAreaInsets();
  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 18 }]}>
      <View style={[styles.shell, wide && styles.shellWide]}>
        <View style={[styles.brandPanel, wide && styles.brandWide]}>
          <CampusBrand reversed />
          <Text style={[styles.brandTitle, wide && styles.brandTitleWide]}>A table for two.</Text>
          {wide ? <>
            <Text style={styles.brandCopy}>Find a food buddy on campus.</Text>
            <View style={styles.illustration}><TableGraphic /></View>
          </> : null}
        </View>
        <View style={[styles.form, wide && styles.formWide]}>
          <Text accessibilityRole="header" style={styles.heading}>{mode === 'login' ? 'Log in' : 'Create an account'}</Text>
          {children}
        </View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16 },
  shell: { width: '100%', maxWidth: 465, alignSelf: 'center', borderRadius: 22, overflow: 'hidden', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  shellWide: { flexDirection: 'row', maxWidth: 1000, minHeight: 545 },
  brandPanel: { backgroundColor: colors.hero, padding: 21 },
  brandWide: { flex: 1, padding: 32 },
  brandTitle: { fontSize: 28, lineHeight: 33, letterSpacing: -1, color: colors.card, fontWeight: '800', marginTop: 12 },
  brandTitleWide: { fontSize: 54, lineHeight: 59, letterSpacing: -2.6, marginTop: 30 },
  brandCopy: { color: colors.heroInk, fontSize: 15, lineHeight: 22, marginTop: 8 },
  illustration: { minHeight: 222, marginTop: 17, alignItems: 'center', justifyContent: 'center' },
  form: { padding: 20, justifyContent: 'center' },
  formWide: { flex: 1.06, padding: 35 },
  heading: { color: colors.text, fontSize: 30, lineHeight: 37, letterSpacing: -1.15, fontWeight: '800', marginBottom: 20 },
});
