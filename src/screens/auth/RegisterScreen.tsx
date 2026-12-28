import React, { useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { TextField } from '../../components/TextField';
import { PasswordField } from '../../components/PasswordField';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import { AuthFrame } from '../../components/AuthFrame';
import { Choices } from '../offers/OfferUI';
import type { AuthStackParamList } from '../../navigation/AuthStack';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export default function RegisterScreen({ navigation }: Props) {
  const { register } = useAuth();
  const [restaurant, setRestaurant] = useState(false);
  const [address, setAddress] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRegister = async () => {
    const normalizedName = displayName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedName || !normalizedEmail || !password || (restaurant && !address.trim())) {
      setError('Please fill in all fields.');
      return;
    }
    if (normalizedName.length < 2 || normalizedName.length > 50) {
      setError('Name must be between 2 and 50 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password should be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter your password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await register(normalizedEmail, password, normalizedName, restaurant ? address.trim() : undefined);
    } catch (err: any) {
      setError(
        err?.code === 'auth/email-already-in-use'
          ? 'This email already has an account. Please log in instead.'
          : err?.code === 'auth/invalid-email'
            ? 'Please enter a valid email address.'
            : 'Could not create the account. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame mode="register">
          <Choices options={['Student', 'Restaurant'] as const} selected={restaurant ? 'Restaurant' : 'Student'}
            select={value => {
              if (loading || (value === 'Restaurant') === restaurant) return;
              setRestaurant(value === 'Restaurant'); setError(''); setDisplayName('');
            }} />
          <TextField
            label={restaurant ? 'Restaurant name' : 'Display Name'}
            placeholder={restaurant ? 'Public business name' : 'Name other students see'}
            value={displayName}
            maxLength={50}
            onChangeText={(value) => {
              setDisplayName(value);
              setError('');
            }}
          />
          {restaurant ? <TextField label="Restaurant address" placeholder="Branch, street and town"
            value={address} onChangeText={setAddress} maxLength={140} /> : null}
          <TextField
            label={restaurant ? 'Business email' : 'University Email'}
            placeholder={restaurant ? 'owner@restaurant.com' : 'you@student.mmu.edu.my'}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setError('');
            }}
          />
          <PasswordField
            label="Password"
            placeholder="At least 6 characters"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              setError('');
            }}
          />
          <PasswordField
            label="Confirm Password"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChangeText={(value) => {
              setConfirmPassword(value);
              setError('');
            }}
          />
          {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
          {restaurant ? <Text style={styles.note}>Use a separate business account. Verify your email and wait for approval before submitting offers.</Text> : null}
          <Button title={restaurant ? 'Apply as a restaurant' : 'Sign Up'} onPress={handleRegister} loading={loading} />
          <Button
            title="Already have an account? Log in"
            variant="quiet"
            onPress={() => navigation.navigate('Login')}
            style={styles.secondaryButton}
          />
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.textMuted, lineHeight: 20, marginBottom: 12 },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    padding: 10,
    marginTop: -4,
    marginBottom: 12,
  },
  secondaryButton: {
    marginTop: 12,
  },
});
