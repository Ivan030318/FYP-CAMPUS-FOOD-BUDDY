import React, { useMemo, useRef } from 'react';
import { ActivityIndicator, Animated, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../../components/Avatar';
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
  const tags = [...new Set([...sharedMealTimes.map(formatMealTime), ...sharedFoodPreferences])].slice(0, 3);
  const photoHeight = Math.max(155, Math.min(290, Math.round(height * 0.3)));

  return <View style={styles.deck}>
    <View style={styles.rail}>
      <Animated.View {...gestures.panHandlers} style={[styles.card, { transform: [{ translateX: x }, { rotate: x.interpolate({ inputRange: [-120, 120], outputRange: ['-6deg', '6deg'], extrapolate: 'clamp' }) }] }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`View ${profile.display_name}'s profile`}
          accessibilityHint="Swipe left to skip or right to send a request." disabled={busy} onPress={onProfile}>
          {photo ? <View style={[styles.photo, { height: photoHeight }]} pointerEvents="none">
            <Image source={{ uri: photo }} resizeMode="cover" style={styles.image} accessible={false} />
          </View> : null}
          <View style={styles.details}>
            <View style={styles.identity}>
              {!photo ? <Avatar name={profile.display_name} size={56} /> : null}
              <View style={styles.identityText}>
                <Text style={styles.name} numberOfLines={2}>{profile.display_name}{profile.age ? `, ${profile.age}` : ''}</Text>
                {profile.course ? <Text style={styles.note} numberOfLines={1}>{profile.course}</Text> : null}
              </View>
              <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
            </View>
            {profile.dining_location?.trim() ? <View style={styles.location}>
              <Ionicons name="location-outline" size={15} color={colors.textMuted} />
              <Text style={styles.locationLabel} numberOfLines={1}>{profile.dining_location}</Text>
            </View> : null}
            {tags.length ? <View style={styles.tags}>{tags.map(tag => <Text key={tag} style={styles.tag}>{tag}</Text>)}</View> : null}
            <DiningBadges uid={profile.user_id} style={styles.dining} />
          </View>
        </Pressable>
        <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
          style={[styles.badge, styles.passBadge, { opacity: x.interpolate({ inputRange: [-68, -24], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
          <Ionicons name="close" size={16} color={colors.danger} /><Text style={styles.passText}>Skip</Text>
        </Animated.View>
        <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
          style={[styles.badge, styles.interestBadge, { opacity: x.interpolate({ inputRange: [24, 68], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
          <Ionicons name="heart" size={15} color={colors.success} /><Text style={styles.interestText}>Interested</Text>
        </Animated.View>
      </Animated.View>
    </View>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Skip this buddy" disabled={busy} onPress={onSkip}
        style={({ pressed }) => [styles.action, styles.skip, pressed && styles.pressed, busy && styles.disabled]}>
        <Ionicons name="close-outline" size={19} color={colors.textMuted} />
        <Text style={styles.skipLabel}>Skip</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Interested: send buddy request" disabled={busy} onPress={onInterest}
        accessibilityState={{ busy, disabled: busy }} style={({ pressed }) => [styles.action, styles.interested, pressed && styles.pressed]}>
        {busy ? <ActivityIndicator size="small" color={colors.card} /> : <Ionicons name="heart-outline" size={18} color={colors.card} />}
        <Text style={styles.interestedLabel}>{busy ? 'Sending…' : 'Interested'}</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  deck: { width: '100%', maxWidth: 490, alignSelf: 'center' },
  rail: { overflow: 'hidden', borderRadius: 21 },
  card: { borderRadius: 21, overflow: 'hidden', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  photo: { backgroundColor: colors.surface, width: '100%' },
  image: { height: '100%', width: '100%' },
  details: { gap: 10, padding: 16 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  identityText: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: 22, letterSpacing: -0.65, fontWeight: '800' },
  note: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  locationLabel: { color: colors.textMuted, fontSize: 13, flex: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { color: colors.primaryDark, backgroundColor: colors.primarySoft, paddingVertical: 5, paddingHorizontal: 9, borderRadius: 12, fontSize: 12 },
  dining: { borderTopWidth: 1, borderTopColor: colors.surface, paddingTop: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 11 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, minWidth: 110,
    borderRadius: 24, paddingHorizontal: 12, paddingVertical: 9 },
  skip: { flex: 1, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  interested: { flex: 1.3, backgroundColor: colors.navy },
  skipLabel: { color: colors.text, fontSize: 14, fontWeight: '700' },
  interestedLabel: { color: colors.card, fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.76 },
  badge: { position: 'absolute', top: 15, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 14,
    borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.card },
  passBadge: { right: 13, borderColor: colors.danger },
  interestBadge: { left: 13, borderColor: colors.success },
  passText: { color: colors.danger, fontWeight: '800' },
  interestText: { color: colors.success, fontWeight: '800' },
});
