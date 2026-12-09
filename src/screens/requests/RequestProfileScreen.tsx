import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BuddyProfileDetails } from '../../components/BuddyProfileDetails';
import { LoadError } from '../../components/LoadError';
import { useAuth } from '../../context/AuthContext';
import type { RequestsStackParamList } from '../../navigation/MainTabs';
import { getPublicUserProfile } from '../../services/userService';
import { colors } from '../../theme/colors';
import type { PublicUserProfile } from '../../types';

type Props = NativeStackScreenProps<RequestsStackParamList, 'RequestProfile'>;
type LoadState =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error' }
  | { kind: 'ready'; profile: PublicUserProfile };

export default function RequestProfileScreen({ route }: Props) {
  const { userId } = route.params;
  const { profile } = useAuth();
  const blocked = !!profile?.blocked_users.includes(userId);
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (blocked) return;
    let active = true;
    setState({ kind: 'loading' });
    getPublicUserProfile(userId).then((result) => {
      if (active) setState(result ? { kind: 'ready', profile: result } : { kind: 'missing' });
    }).catch(() => {
      if (active) setState({ kind: 'error' });
    });
    return () => { active = false; };
  }, [userId, blocked, attempt]);

  if (blocked || state.kind === 'missing') {
    return <View style={styles.center}>
      <Text accessibilityRole="header" style={styles.unavailable}>Profile unavailable</Text>
      <Text style={styles.description}>{blocked ? 'You’ve blocked this student.' : 'This profile no longer exists.'}</Text>
    </View>;
  }
  if (state.kind === 'error') return <LoadError title="Could not load this profile" onRetry={() => setAttempt(value => value + 1)} />;
  if (state.kind === 'loading') {
    return <View style={styles.center}><ActivityIndicator accessibilityLabel="Loading profile" color={colors.primary} /></View>;
  }

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <BuddyProfileDetails profile={state.profile} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  unavailable: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 8 },
  description: { color: colors.textMuted, textAlign: 'center' },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 20, paddingBottom: 24 },
});
