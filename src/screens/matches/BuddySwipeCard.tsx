import React, { useMemo, useRef } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { DiningBadges } from '../../components/DiningBadges';
import { useProfilePhoto } from '../../components/ProfilePhoto';
import { colors } from '../../theme/colors';
import { formatMealTime } from '../../types';
import type { MatchCandidate } from '../../services/matchService';

export function BuddySwipeCard({ candidate, busy, onSkip, onInterest, onProfile }: {
  candidate: MatchCandidate;
  busy: boolean;
  onSkip: () => void;
  onInterest: () => void;
  onProfile: () => void;
}) {
  const { profile, sharedMealTimes, sharedFoodPreferences } = candidate;
  const photo = useProfilePhoto(profile.user_id);
  const x = useRef(new Animated.Value(0)).current;
  const { width, height } = useWindowDimensions();
  const threshold = Math.min(110, Math.max(65, width * 0.22));
  const gestures = useMemo(() => {
    const settle = () => Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 24, bounciness: 3 }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) => !busy && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3,
      onPanResponderGrant: () => x.stopAnimation(),
      onPanResponderMove: (_, { dx }) => x.setValue(dx * 0.6),
      onPanResponderRelease: (_, { dx }) => {
        settle();
        if (!busy && dx >= threshold) onInterest();
        else if (!busy && dx <= -threshold) onSkip();
      },
      onPanResponderTerminate: settle,
    });
  }, [x, busy, threshold, onInterest, onSkip]);
  const tags = [...new Set([...sharedMealTimes.map(formatMealTime), ...sharedFoodPreferences])].slice(0, 4);
  const photoHeight = Math.max(160, Math.min(300, Math.round(height * 0.29)));

  return <View style={styles.deck}>
    <View style={styles.rail}>
      <Animated.View {...gestures.panHandlers} style={[styles.card, { transform: [{ translateX: x }, { rotate: x.interpolate({ inputRange: [-120, 120], outputRange: ['-6deg', '6deg'], extrapolate: 'clamp' }) }] }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`View ${profile.display_name}'s profile`} disabled={busy} onPress={onProfile}>
          <View style={[styles.photo, { height: photoHeight }]}>
            {photo ? <Image source={{ uri: photo }} resizeMode="cover" style={StyleSheet.absoluteFill} accessible={false} />
              : <Avatar name={profile.display_name} size={96} />}
            <Animated.View pointerEvents="none" style={[styles.badge, styles.passBadge,
              { opacity: x.interpolate({ inputRange: [-70, -30], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
              <Text style={styles.passText}>SKIP</Text>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.badge, styles.interestBadge,
              { opacity: x.interpolate({ inputRange: [30, 70], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
              <Text style={styles.interestText}>INTERESTED</Text>
            </Animated.View>
          </View>
          <View style={styles.details}>
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={2}>{profile.display_name}{profile.age ? `, ${profile.age}` : ''}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </View>
            {profile.course || profile.dining_location ? <Text style={styles.note} numberOfLines={2}>{[profile.course, profile.dining_location].filter(Boolean).join(' · ')}</Text> : null}
            <DiningBadges uid={profile.user_id} />
            {tags.length ? <View style={styles.tags}>{tags.map(tag => <Text key={tag} style={styles.tag}>{tag}</Text>)}</View> : null}
          </View>
        </Pressable>
      </Animated.View>
    </View>
    <View style={styles.actions}>
      <Button title="Skip" accessibilityLabel="Skip this buddy" variant="outline" disabled={busy} onPress={onSkip} style={styles.button} />
      <Button title="Interested" accessibilityLabel="Interested: send buddy request" disabled={busy} loading={busy} onPress={onInterest} style={styles.button} />
    </View>
    <Text style={styles.hint}>Swipe left to skip · Swipe right to send a request</Text>
  </View>;
}

const styles = StyleSheet.create({
  deck: { width: '100%', maxWidth: 490, alignSelf: 'center' },
  rail: { overflow: 'hidden', borderRadius: 18 },
  card: { borderRadius: 18, overflow: 'hidden', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  photo: { width: '100%', backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  details: { gap: 7, padding: 15 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, color: colors.text, fontSize: 23, letterSpacing: -0.5, fontWeight: '800' },
  note: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tag: { color: colors.textMuted, backgroundColor: colors.background, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 7, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 11 },
  button: { flex: 1 },
  hint: { color: colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 10 },
  badge: { position: 'absolute', top: 15, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.card },
  passBadge: { right: 13, borderColor: colors.danger },
  interestBadge: { left: 13, borderColor: colors.success },
  passText: { color: colors.danger, fontWeight: '800' },
  interestText: { color: colors.success, fontWeight: '800' },
});
