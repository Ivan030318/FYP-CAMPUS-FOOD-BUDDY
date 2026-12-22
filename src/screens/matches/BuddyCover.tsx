import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useProfilePhoto } from '../../components/ProfilePhoto';
import { colors } from '../../theme/colors';

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = Array.from(parts[0])[0] || '?';
  const last = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] : '';
  return (first + last).toUpperCase();
}

export function BuddyCover({ uid, name, small }: {
  uid: string;
  name: string;
  small: boolean;
}) {
  const photo = useProfilePhoto(uid);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

  return <View style={[styles.cover, small && styles.smallCover]} pointerEvents="none"
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {photo && photo !== failedPhoto ? (
      <Image source={{ uri: photo }} resizeMode="cover" style={StyleSheet.absoluteFill}
        fadeDuration={0} onError={() => setFailedPhoto(photo)} />
    ) : (
      <Text style={[styles.initials, small && styles.smallInitials]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {initials(name)}
      </Text>
    )}
  </View>;
}

const styles = StyleSheet.create({
  cover: {
    flexGrow: 1, minHeight: 116, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primarySoft, overflow: 'hidden',
  },
  smallCover: { minHeight: 98 },
  initials: { marginTop: 20, color: colors.primaryDark, fontSize: 44, fontWeight: '800', letterSpacing: -1 },
  smallInitials: { fontSize: 34 },
});
