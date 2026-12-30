import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { CampusBrand, TableGraphic } from './CampusBrand';
import type { Portal } from '../services/accessPortal';
import { Ionicons } from '@expo/vector-icons';
import { ink, paper, rule, serif } from '../theme/people';

export function AuthFrame({ mode, portal, children }: { mode: 'login' | 'register'; portal: Portal; children: React.ReactNode }) {
  const wide = useWindowDimensions().width >= 800;
  const insets = useSafeAreaInsets();
  if (portal !== 'student') {
    const restaurant = portal === 'restaurant';
    const accent = restaurant ? colors.secondary : colors.navy;
    return <KeyboardAvoidingView style={[styles.screen, { backgroundColor: restaurant ? paper : colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.portal}>
          <View style={styles.portalBrand}>
            <Ionicons name={restaurant ? 'storefront-outline' : 'shield-checkmark-outline'} color={accent} size={23} />
            <Text style={[styles.brandLabel, { color: accent }]}>Campus Food Buddy</Text>
          </View>
          <Text accessibilityRole="header" style={[styles.portalTitle, restaurant && { fontFamily: serif }]}>
            {restaurant ? mode === 'register' ? 'Restaurant application' : 'Restaurant portal' : 'Admin console'}
          </Text>
          <Text style={styles.subtitle}>{restaurant ? mode === 'register'
            ? 'Tell us about your restaurant and the branch students can visit.'
            : 'Manage offers and redeem student coupons.'
            : 'Sign in with your assigned administrator account.'}</Text>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>;
  }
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
          <Text accessibilityRole="header" style={styles.heading}>{mode === 'login' ? 'Student login' : 'Student sign-up'}</Text>
          {children}
        </View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  portal: { width: '100%', maxWidth: 440, alignSelf: 'center', backgroundColor: colors.card,
    borderWidth: 1, borderColor: rule, borderRadius: 20, paddingHorizontal: 24, paddingVertical: 26 },
  portalBrand: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 25 },
  brandLabel: { fontWeight: '600', fontSize: 15, flexShrink: 1 },
  portalTitle: { fontSize: 30, color: ink, letterSpacing: -0.7, fontWeight: '600' },
  subtitle: { color: colors.textMuted, fontSize: 15, lineHeight: 21, marginTop: 8, marginBottom: 26 },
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
