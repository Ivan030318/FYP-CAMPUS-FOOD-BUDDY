import React, { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { TextInputProps } from 'react-native';
import { TextField } from './TextField';
import { colors } from '../theme/colors';

interface Props extends Omit<TextInputProps, 'secureTextEntry'> {
  label: string;
  error?: string;
}

/** A reusable, accessible password field with a touch target to reveal or hide text. */
export function PasswordField({ label, error, ...props }: Props) {
  const [hidden, setHidden] = useState(true);

  return (
    <TextField
      {...props}
      label={label}
      error={error}
      secureTextEntry={hidden}
      rightAccessory={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
          hitSlop={10}
          onPress={() => setHidden((value) => !value)}
          style={styles.toggle}
        >
          <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={21} color={colors.primary} />
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  toggle: { width: 46, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
