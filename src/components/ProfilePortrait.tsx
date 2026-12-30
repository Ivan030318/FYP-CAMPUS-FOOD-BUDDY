import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useProfilePhoto } from './ProfilePhoto';
import { colors } from '../theme/colors';
import { serif } from '../theme/people';

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = Array.from(parts[0])[0] || '?';
  const last = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] : '';
  return (first + last).toUpperCase();
}

export function ProfilePortrait({ uid, name, size }: {
  uid: string;
  name: string;
  size: number;
}) {
  const photo = useProfilePhoto(uid);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

  const hasPhoto = photo && photo !== failedPhoto;
  return <View style={[styles.cover, { width: size, height: size, borderRadius: size / 2 }]} pointerEvents="none"
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {hasPhoto ? (
      <Image source={{ uri: photo }} resizeMode="cover" style={StyleSheet.absoluteFill}
        fadeDuration={0} onError={() => setFailedPhoto(photo)} />
    ) : (
      <Text style={[styles.initials, { fontSize: size * 0.35 }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {initials(name)}
      </Text>
    )}
  </View>;
}

const styles = StyleSheet.create({
  cover: {
    alignSelf: 'center', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primarySoft, overflow: 'hidden',
  },
  initials: { color: colors.primaryDark, fontFamily: serif, letterSpacing: -1 },
});
