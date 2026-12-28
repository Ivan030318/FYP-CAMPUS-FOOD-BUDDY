import React, { useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ADMIN_USERNAME, useAuth } from '../../context/AuthContext';
import { TextField } from '../../components/TextField';
import { PasswordField } from '../../components/PasswordField';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import { AuthFrame } from '../../components/AuthFrame';
import type { AuthStackParamList } from '../../navigation/AuthStack';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export default function LoginScreen({ navigation }: Props) {
  const { login, resetPassword } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isAdminLogin = identifier.trim().toLowerCase() === ADMIN_USERNAME;

  const handleLogin = async () => {
    if (loading || resetting) return;
    if (!identifier.trim() || !password) {
      setError('Enter your email or admin username and your password.');
      return;
    }
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await login(identifier, password);
    } catch (err: any) {
      const code = err?.code;
      if (code === 'admin-login/not-configured') {
        setError('Admin username login isn’t set up. Use the admin account email to log in.');
      } else if (code === 'admin-login/not-authorized') {
        setError('This account does not have admin access.');
      } else if (['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(code)) {
        setError(isAdminLogin ? 'Incorrect admin password.' : 'Incorrect email or password. Please try again.');
      } else if (code === 'auth/invalid-email') {
        setError('Enter a valid email address, or type admin for admin sign-in.');
      } else {
        setError('Could not log in. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (loading || resetting) return;
    if (!identifier.trim() || isAdminLogin) {
      setError('');
      setNotice(isAdminLogin ? 'Enter the admin account’s email to reset its password.' : 'Enter your email address first, then tap Forgot password.');
      return;
    }
    setError('');
    setNotice('');
    setResetting(true);
    try {
      await resetPassword(identifier.trim());
      setNotice('Password reset email sent. Check your inbox and spam folder.');
    } catch (err: any) {
      setNotice(
        err?.code === 'auth/invalid-email'
          ? 'Please enter a valid email address.'
          : 'Could not send the reset email. Please try again.'
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <AuthFrame mode="login">
          <TextField
            label="Email or admin username"
            accessibilityLabel="Email or admin username"
            placeholder="Student or restaurant email, or admin"
            autoCapitalize="none"
            autoComplete="username"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!loading && !resetting}
            value={identifier}
            onChangeText={(value) => {
              setIdentifier(value);
              setError('');
              setNotice('');
            }}
          />
          <PasswordField
            label="Password"
            placeholder="••••••••"
            editable={!loading && !resetting}
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              setError('');
              setNotice('');
            }}
          />
          {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
          {notice ? <Text accessibilityRole="alert" style={styles.noticeText}>{notice}</Text> : null}
          <Button title="Log In" onPress={handleLogin} loading={loading} disabled={resetting} />
          <Button
            title="Forgot password?"
            variant="quiet"
            onPress={handlePasswordReset}
            loading={resetting}
            disabled={loading}
            style={styles.resetButton}
          />
          <Button
            title="Sign up as a student or restaurant"
            variant="outline"
            onPress={() => navigation.navigate('Register')}
            disabled={loading || resetting}
            style={styles.secondaryButton}
          />
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  errorText: {
    color: colors.danger,
    fontSize: 13,
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    padding: 10,
    marginTop: -4,
    marginBottom: 12,
  },
  noticeText: {
    color: colors.success,
    fontSize: 13,
    backgroundColor: colors.secondarySoft,
    borderRadius: 10,
    padding: 10,
    marginTop: -4,
    marginBottom: 12,
  },
  resetButton: { marginTop: 2 },
  secondaryButton: {
    marginTop: 12,
  },
});

