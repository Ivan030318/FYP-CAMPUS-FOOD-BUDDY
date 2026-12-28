import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import AuthStack from './AuthStack';
import MainTabs from './MainTabs';
import AdminNavigator from './AdminNavigator';
import { MerchantHome } from '../screens/offers/PromotionConsole';
import { colors } from '../theme/colors';
import { LoadError } from '../components/LoadError';
import { AccountSuspended } from '../components/AccountSuspended';

const theme = { ...DefaultTheme, colors: {
  ...DefaultTheme.colors, primary: colors.primary, background: colors.background,
  card: colors.card, text: colors.text, border: colors.border, notification: colors.primary,
} };

export default function RootNavigator() {
  const { firebaseUser, initializing, isAdmin, partner, accountSuspended, profileError, retryProfile, logout } = useAuth();

  if (initializing) {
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

  return (
    <NavigationContainer theme={theme}>{!firebaseUser ? <AuthStack /> : isAdmin ? <AdminNavigator />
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
