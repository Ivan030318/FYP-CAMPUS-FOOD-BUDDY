import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AdminHomeScreen from '../screens/admin/AdminHomeScreen';
import { PromotionConsole } from '../screens/offers/PromotionConsole';
import AdminReportsScreen from '../screens/admin/AdminReportsScreen';
import AdminAccountsScreen from '../screens/admin/AdminAccountsScreen';
import { colors } from '../theme/colors';

export type AdminStackParamList = {
  AdminHome: undefined;
  Promotions: undefined;
  AdminReports: { filter: 'pending' | 'resolved' | 'all' } | undefined;
  AdminAccounts: undefined;
  AdminHashDemo: undefined;
};

const Stack = createNativeStackNavigator<AdminStackParamList>();

export default function AdminNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text, fontSize: 17, fontWeight: '600' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="AdminHome" component={AdminHomeScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Promotions" component={PromotionConsole} options={{ title: 'Restaurants & offers' }} />
      <Stack.Screen name="AdminReports" component={AdminReportsScreen} options={{ title: 'Reports' }} />
      <Stack.Screen name="AdminAccounts" component={AdminAccountsScreen} options={{ title: 'Account Safety' }} />
      {__DEV__ && (
        <Stack.Screen
          name="AdminHashDemo"
          getComponent={() => require('../screens/admin/AdminHashDemoScreen').default}
          options={{ title: 'Password Hash Demo' }}
        />
      )}
    </Stack.Navigator>
  );
}
