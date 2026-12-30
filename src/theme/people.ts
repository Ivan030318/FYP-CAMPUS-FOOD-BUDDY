import { Platform, StyleSheet } from 'react-native';

export const paper = '#FCFBF8';
export const ink = '#202129';
export const rule = '#E5E3DF';
export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' });

export const people = StyleSheet.create({
  screen: { flex: 1, backgroundColor: paper },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, fontFamily: serif, fontSize: 30, letterSpacing: -1, color: ink },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  name: { color: ink, fontFamily: serif, fontSize: 31, letterSpacing: -0.7, textAlign: 'center', marginTop: 16 },
  meta: { fontSize: 14, lineHeight: 20, color: '#676970', textAlign: 'center', marginTop: 5 },
  bio: { maxWidth: 345, color: ink, textAlign: 'center', fontSize: 16, lineHeight: 24, marginTop: 17 },
  pressed: { opacity: 0.58 },
});
