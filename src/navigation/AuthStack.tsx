import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import type { Portal } from '../services/accessPortal';

export type AuthStackParamList = {
  Login: undefined;
  Register: { portal: Exclude<Portal, 'admin'> };
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

export default function AuthStack({ portal, backToStudents }: { portal: Portal; backToStudents: () => void }) {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login">
        {props => <LoginScreen {...props} portal={portal} backToStudents={backToStudents} />}
      </Stack.Screen>
      {portal !== 'admin' ? <Stack.Screen name="Register" component={RegisterScreen} /> : null}
    </Stack.Navigator>
  );
}
