import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { colors } from '../theme/colors';

interface Props {
  name: string;
  uri?: string | null;
  size?: number;
}
const swatches = [
  { background: colors.primarySoft, foreground: colors.primaryDark },
  { background: colors.secondarySoft, foreground: colors.success },
  { background: '#F3EAFE', foreground: '#6738A0' },
  { background: '#E4F1FE', foreground: '#19568A' },
  { background: '#F5F6CD', foreground: '#58610C' },
];

export function Avatar({ name, uri, size = 48 }: Props) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  const paletteIndex = Array.from(name).reduce((hash, char) => (hash + char.charCodeAt(0)) % swatches.length, 0);
  const { background, foreground } = swatches[paletteIndex];
  const dimensionStyle = { width: size, height: size, borderRadius: size / 2 };

  if (uri) {
    return <Image source={{ uri }} style={[styles.image, dimensionStyle]} accessibilityLabel={`${name} profile picture`} />;
  }

  return (
    <View style={[styles.placeholder, dimensionStyle, { backgroundColor: background }]} accessibilityLabel={`${name} avatar`}>
      <Text style={[styles.initial, { fontSize: size * 0.4, color: foreground }]}>{initial}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    backgroundColor: colors.border,
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontWeight: '800',
  },
});
