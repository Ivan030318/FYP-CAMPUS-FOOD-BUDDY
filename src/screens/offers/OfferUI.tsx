import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { ink, people, rule, serif } from '../../theme/people';
import { localDate, type Draft } from '../../services/promotions';

export function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function Choices<T extends string>({ options, selected, select }: {
  options: readonly T[]; selected: T; select: (value: T) => void;
}) {
  return <View style={ui.choices} accessibilityRole="radiogroup">
    {options.map(option => <Pressable key={option} accessibilityRole="radio"
      aria-checked={selected === option} onPress={() => select(option)}
      style={({ pressed }) => [ui.choice, option === selected && ui.active, pressed && people.pressed]}>
      <Text style={[ui.choiceLabel, option === selected && ui.selected]}>{option}</Text>
    </Pressable>)}
  </View>;
}

export function OfferCard({ offer, children }: { offer: Draft; children?: React.ReactNode }) {
  const ad = offer.kind === 'ad';
  return <View style={[ui.card, ad && ui.ad]}>
    <View style={ui.horizontal}>
      <Ionicons name={ad ? 'megaphone-outline' : 'ticket-outline'} size={17} color={ad ? colors.warning : colors.secondary} />
      <Text style={[ui.kicker, ad && { color: colors.warning }]}>{ad ? 'ADVERTISEMENT' : 'STUDENT COUPON'}</Text>
      <Text style={ui.caption}>{offer.area}</Text>
    </View>
    <Text style={ui.headline}>{offer.title}</Text>
    <Text style={ui.terms}>{offer.terms}</Text>
    <View style={ui.rule} />
    <Text style={ui.strong}>{offer.name}</Text>
    <Text style={ui.caption}>{offer.address}</Text>
    <Text style={ui.caption}>Through {localDate(offer.endsAt)} · Malaysia time</Text>
    {children}
  </View>;
}

export const ui = StyleSheet.create({
  body: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 48 },
  heading: { fontFamily: serif, fontSize: 30, letterSpacing: -0.7, color: ink, flexShrink: 1 },
  horizontal: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 16 },
  choice: { flexGrow: 1, paddingHorizontal: 10, minHeight: 42, justifyContent: 'center', alignItems: 'center',
    borderRadius: 12, backgroundColor: '#EFEEE9' },
  active: { backgroundColor: ink },
  choiceLabel: { color: colors.textMuted, fontWeight: '500', fontSize: 14 },
  selected: { color: colors.card },
  card: { backgroundColor: colors.card, borderColor: rule, borderWidth: 1, borderRadius: 20, padding: 19, marginBottom: 16, gap: 5 },
  ad: { backgroundColor: '#FFF5DC', borderColor: '#F3E4BE' },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.1, color: colors.secondary, flexGrow: 1 },
  headline: { fontFamily: serif, fontSize: 27, letterSpacing: -0.5, color: ink, marginTop: 9 },
  terms: { fontSize: 15, lineHeight: 22, color: ink },
  rule: { borderBottomWidth: 1, borderColor: rule, borderStyle: 'dashed', marginVertical: 9 },
  caption: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  strong: { fontSize: 16, fontWeight: '600', color: ink },
  label: { color: ink, fontSize: 14, fontWeight: '600', marginBottom: 9 },
  note: { fontSize: 14, lineHeight: 21, color: colors.textMuted, marginVertical: 12 },
  error: { color: colors.danger, lineHeight: 20, marginVertical: 10 },
  good: { color: colors.success, fontWeight: '600', marginTop: 10 },
  action: { marginTop: 10, backgroundColor: ink, borderRadius: 15 },
  half: { flex: 1, minWidth: 105, marginTop: 8 },
  code: { color: ink, fontSize: 21, fontWeight: '600', letterSpacing: 1.5, marginVertical: 6, textAlign: 'center' },
});
