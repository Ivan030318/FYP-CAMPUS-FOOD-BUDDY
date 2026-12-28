import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, Linking, StyleSheet, Text } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import AuthStack from './AuthStack';
import MainTabs from './MainTabs';
import AdminNavigator from './AdminNavigator';
import { MerchantHome } from '../screens/offers/PromotionConsole';
import { colors } from '../theme/colors';
import { LoadError } from '../components/LoadError';
import { AccountSuspended } from '../components/AccountSuspended';
import { Button } from '../components/Button';
import { accountPortal, nativePortal, type Portal } from '../services/accessPortal';
import { webPortal } from '../config/firebase';

const theme = { ...DefaultTheme, colors: {
  ...DefaultTheme.colors, primary: colors.primary, background: colors.background,
  card: colors.card, text: colors.text, border: colors.border, notification: colors.primary,
} };

export default function RootNavigator() {
  const { firebaseUser, initializing, isAdmin, partner, accountSuspended, profileError, retryProfile, logout } = useAuth();
  // A normal native launch resumes the signed-in user. A dedicated link must
  // never silently replace a different account already using the phone.
  const [entry, setEntry] = useState<Portal | null | undefined>(webPortal ?? undefined);
  useEffect(() => {
    if (webPortal) return;
    let initial = true;
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const portal = nativePortal(url);
      if (portal) { initial = false; setEntry(portal); }
    });
    void Linking.getInitialURL().catch(() => null).then(url => {
      if (initial) setEntry(nativePortal(url));
    });
    return () => { initial = false; subscription.remove(); };
  }, []);
  const backToStudents = () => {
    if (webPortal) window.location.assign('/');
    else setEntry('student');
  };

  if (initializing || entry === undefined) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (firebaseUser && accountSuspended) return <AccountSuspended />;

  if (firebaseUser && profileError) {
    return <LoadError title="Could not load your profile" message={profileError} onRetry={retryProfile} onLogout={logout} />;
  }

  if (firebaseUser && entry && entry !== accountPortal(isAdmin, !!partner)) {
    return <View style={[styles.loading, { padding: 28, gap: 16 }]}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 20, fontWeight: '600' }}>Different account signed in</Text>
      <Text style={{ color: colors.textMuted, textAlign: 'center' }}>Log out before switching to this sign-in page.</Text>
      <Button title="Log out" onPress={() => void logout()} />
      {!webPortal ? <Button variant="quiet" title="Keep current account" onPress={() => setEntry(null)} /> : null}
    </View>;
  }

  return (
    <NavigationContainer theme={theme}>{!firebaseUser
      ? <AuthStack key={entry ?? 'student'} portal={entry ?? 'student'} backToStudents={backToStudents} />
      : isAdmin ? <AdminNavigator />
      : partner ? <MerchantHome /> : <MainTabs />}</NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
