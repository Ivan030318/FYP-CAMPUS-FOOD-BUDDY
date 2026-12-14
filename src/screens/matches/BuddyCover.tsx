import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProfileAvatar } from '../../components/ProfilePhoto';
import type { MatchCandidate } from '../../services/matchService';

// These are decorative banners. Only the circular avatar uses the student's photo.
const scenes = [
  require('../../../assets/discover/terrace.jpg'),
  require('../../../assets/discover/grove.jpg'),
  require('../../../assets/discover/market.jpg'),
  require('../../../assets/discover/cafe.jpg'),
];

function sceneFor(uid: string) {
  const seed = Array.from(uid).reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 0);
  return scenes[seed % scenes.length];
}

export function BuddyCover({ candidate, small }: {
  candidate: MatchCandidate;
  small: boolean;
}) {
  const { profile, score } = candidate;
  const size = small ? 72 : 94;
  return <View style={styles.cover} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <View style={[styles.scene, small && styles.smallScene]}>
      <Image source={sceneFor(profile.user_id)} resizeMode="cover" style={styles.image} fadeDuration={0} />
    </View>
    <View style={[styles.header, { paddingHorizontal: small ? 16 : 22 }]}>
      <View style={[styles.frame, { marginTop: -Math.round(size * 0.54) }]}>
        <ProfileAvatar uid={profile.user_id} name={profile.display_name} size={size} />
      </View>
      <View style={styles.match}>
        <Ionicons name="sparkles" size={15} color="#DB3853" />
        <Text style={styles.score}>{score}% match</Text>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  cover: { flexGrow: 1 },
  scene: { flexGrow: 1, minHeight: 110, overflow: 'hidden', backgroundColor: '#E8EEF4' },
  image: { position: 'absolute', width: '100%', height: '100%' },
  smallScene: { minHeight: 72 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  frame: { padding: 4, borderRadius: 60, backgroundColor: '#FFFFFF' },
  match: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  score: { color: '#BC2544', fontSize: 14, fontWeight: '700' },
});
