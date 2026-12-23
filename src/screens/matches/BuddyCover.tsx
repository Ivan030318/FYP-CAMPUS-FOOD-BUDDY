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

export function BuddyCover({ uid, name, height }: {
  uid: string;
  name: string;
  height: number;
}) {
  const photo = useProfilePhoto(uid);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

  const hasPhoto = photo && photo !== failedPhoto;
  return <View style={[styles.cover, { height: hasPhoto ? height : Math.min(height, 184) }]} pointerEvents="none"
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {hasPhoto ? (
      <Image source={{ uri: photo }} resizeMode="cover" style={StyleSheet.absoluteFill}
        fadeDuration={0} onError={() => setFailedPhoto(photo)} />
    ) : (
      <Text style={styles.initials} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {initials(name)}
      </Text>
    )}
  </View>;
}

const styles = StyleSheet.create({
  cover: {
    alignItems: 'center', justifyContent: 'center', borderRadius: 18,
    backgroundColor: colors.background, overflow: 'hidden',
  },
  initials: { color: colors.textMuted, fontSize: 52, fontWeight: '600', letterSpacing: -1 },
});
