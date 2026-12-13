import React from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DiningBadges } from '../../components/DiningBadges';
import type { MatchCandidate } from '../../services/matchService';
import { colors } from '../../theme/colors';
import { formatMealTime } from '../../types';
import { BuddyCover } from './BuddyCover';
import { useBuddySwipe } from './useBuddySwipe';

type Props = {
  candidate: MatchCandidate;
  next?: MatchCandidate;
  coverHeight: number;
  compact: boolean;
  busy: boolean;
  onSkip: () => void;
  onInterest: (animateOut: () => Promise<void>) => Promise<void>;
  onProfile: () => void;
};

export function BuddySwipeCard({ candidate, next, coverHeight, compact, busy, onSkip, onInterest, onProfile }: Props) {
  const { profile } = candidate;
  const { x, choose, panHandlers, width, canOpen } = useBuddySwipe({ uid: profile.user_id, busy, onSkip, onInterest });
  const rotate = x.interpolate({ inputRange: [-180, 0, 180], outputRange: ['-7deg', '0deg', '7deg'], extrapolate: 'clamp' });
  const peek = x.interpolate({ inputRange: [-170, 0, 170], outputRange: [1, 0.94, 1], extrapolate: 'clamp' });

  return <View>
    <View onLayout={e => { width.current = e.nativeEvent.layout.width; }} {...panHandlers} style={styles.deck}>
      {/* Keep the next cover mounted as it comes to the front, without a second tap target. */}
      {(next ? [next, candidate] : [candidate]).map(item => {
        const behind = item !== candidate;
        return <Animated.View key={item.profile.user_id}
          pointerEvents={behind ? 'none' : 'auto'} accessibilityElementsHidden={behind}
          importantForAccessibility={behind ? 'no-hide-descendants' : 'auto'} aria-hidden={behind}
          style={behind ? [styles.back, { transform: [{ scale: peek }] }]
            : [styles.front, { transform: [{ translateX: x }, { rotate }] }]}>
          <Pressable disabled={behind || busy} accessibilityRole="button"
            accessibilityLabel={`View ${item.profile.display_name}'s profile, ${item.score}% match. ${[...item.sharedMealTimes, ...item.sharedFoodPreferences].join(', ')}`}
            accessibilityHint="Tap for the full profile. Swipe left to skip or right to send a buddy invite."
            onPress={() => { if (canOpen()) onProfile(); }} style={styles.card}>
            <BuddyCover uid={item.profile.user_id} name={item.profile.display_name} height={coverHeight} score={item.score} />
            <BuddyDetails candidate={item} compact={compact} />
          </Pressable>
          {!behind ? <>
            <SwipeCue x={x} invite={false} />
            <SwipeCue x={x} invite />
          </> : null}
        </Animated.View>;
      })}
    </View>

    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Skip ${profile.display_name}`}
        disabled={busy} onPress={() => void choose(-1)}
        style={({ pressed }) => [styles.button, styles.skip, pressed && styles.pressed, busy && styles.disabled]}>
        <Ionicons name="close" size={22} color={colors.text} />
        <Text style={styles.buttonLabel}>Skip</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Send a buddy invite to ${profile.display_name}`}
        accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={() => void choose(1)}
        style={({ pressed }) => [styles.button, styles.invite, pressed && styles.pressed, busy && styles.disabled]}>
        {busy ? <ActivityIndicator size="small" color={colors.card} /> :
          <Ionicons name="restaurant" size={19} color={colors.card} />}
        <Text style={[styles.buttonLabel, styles.inviteLabel]}>{busy ? 'Sending…' : 'Send invite'}</Text>
      </Pressable>
    </View>
  </View>;
}

function BuddyDetails({ candidate, compact }: Pick<Props, 'candidate' | 'compact'>) {
  const { profile, sharedMealTimes, sharedFoodPreferences, sameDiningLocation } = candidate;
  const meal = sharedMealTimes[0];
  const food = sharedFoodPreferences.find(value => value !== 'No Specific Preference');
  const spot = profile.dining_location?.trim();
  const bio = profile.bio?.trim();
  return <View style={[styles.details, compact && styles.compact]}>
    <View style={styles.identity}>
      <View style={styles.identityText}>
        <Text style={[styles.name, compact && styles.compactName]} numberOfLines={2}>{profile.display_name}{profile.age ? `, ${profile.age}` : ''}</Text>
        {profile.course ? <Text style={styles.meta} numberOfLines={1}>{profile.course}</Text> : null}
      </View>
      <View style={styles.more}><Ionicons name="arrow-forward" size={20} color={colors.text} /></View>
    </View>
    {bio ? <Text style={styles.bio} numberOfLines={compact ? 1 : 2}>{bio}</Text> : null}
    {meal || food || (sameDiningLocation && spot) ? <View style={styles.shared}>
      {meal ? <View style={[styles.pill, styles.meal]}>
        <Ionicons name="time-outline" size={15} color="#943B13" />
        <Text numberOfLines={1} style={[styles.pillText, styles.mealText]}>{formatMealTime(meal)}</Text>
      </View> : null}
      {food ? <View style={[styles.pill, styles.food]}>
        <Ionicons name="restaurant-outline" size={15} color={colors.success} />
        <Text numberOfLines={1} style={[styles.pillText, styles.foodText]}>{food}</Text>
      </View> : null}
      {sameDiningLocation && spot ? <View style={[styles.pill, styles.place]}>
        <Ionicons name="location-outline" size={15} color={colors.primaryDark} />
        <Text numberOfLines={1} style={[styles.pillText, styles.placeText]}>{spot}</Text>
      </View> : null}
    </View> : null}
    {spot && !sameDiningLocation ? <View style={styles.location}>
      <Ionicons name="location-outline" size={16} color={colors.textMuted} />
      <Text style={styles.meta} numberOfLines={1}>{spot}</Text>
    </View> : null}
    <DiningBadges uid={profile.user_id} hideEmpty />
  </View>;
}

function SwipeCue({ x, invite }: { x: Animated.Value; invite: boolean }) {
  const opacity = x.interpolate({
    inputRange: invite ? [18, 75] : [-75, -18], outputRange: invite ? [0, 1] : [1, 0], extrapolate: 'clamp',
  });
  return <Animated.View pointerEvents="none" accessibilityElementsHidden aria-hidden
    importantForAccessibility="no-hide-descendants"
    style={[styles.cue, invite ? styles.sendCue : styles.skipCue, { opacity }]}>
    <Ionicons name={invite ? 'restaurant' : 'close'} size={20} color={colors.card} />
    <Text style={styles.cueText}>{invite ? 'Invite' : 'Skip'}</Text>
  </Animated.View>;
}

const styles = StyleSheet.create({
  deck: { width: '100%', ...(Platform.OS === 'web' ? { touchAction: 'pan-y' as const } : {}) },
  front: { backgroundColor: colors.card, borderRadius: 28, shadowColor: '#653C29', shadowRadius: 15,
    shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.13, elevation: 5 },
  back: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: colors.card, overflow: 'hidden', borderRadius: 28 },
  card: { overflow: 'hidden', borderRadius: 28, backgroundColor: colors.card },
  details: { paddingHorizontal: 19, paddingTop: 15, paddingBottom: 19, gap: 10, marginTop: -16,
    borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.card },
  compact: { paddingTop: 12, paddingBottom: 13, gap: 7, paddingHorizontal: 15 },
  compactName: { fontSize: 23 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  identityText: { flex: 1, gap: 2 },
  name: { fontSize: 26, fontWeight: '800', letterSpacing: -0.8, color: colors.text },
  meta: { flexShrink: 1, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  more: { transform: [{ rotate: '-45deg' }], width: 36, height: 36, backgroundColor: '#F6F3F0', borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bio: { fontSize: 15, lineHeight: 21, color: '#394056' },
  shared: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pill: { maxWidth: '100%', flexDirection: 'row', gap: 5, alignItems: 'center',
    borderRadius: 16, paddingVertical: 7, paddingHorizontal: 11 },
  pillText: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  meal: { backgroundColor: '#FFE9D7' },
  mealText: { color: '#943B13' },
  food: { backgroundColor: colors.secondarySoft },
  foodText: { color: colors.success },
  place: { backgroundColor: colors.primarySoft },
  placeText: { color: colors.primaryDark },
  location: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 18 },
  button: { minHeight: 54, borderRadius: 27, flexDirection: 'row', gap: 7, alignItems: 'center',
    justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 12 },
  skip: { flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: '#E7DED5' },
  invite: { flex: 1.65, backgroundColor: '#C8411A' },
  buttonLabel: { fontSize: 16, flexShrink: 1, fontWeight: '700', color: colors.text, textAlign: 'center' },
  inviteLabel: { color: colors.card },
  pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.65 },
  cue: { position: 'absolute', top: '28%', flexDirection: 'row', gap: 6, alignItems: 'center',
    borderRadius: 22, borderWidth: 2, borderColor: colors.card, paddingHorizontal: 16, paddingVertical: 9 },
  skipCue: { right: 22, backgroundColor: colors.navy, transform: [{ rotate: '9deg' }] },
  sendCue: { left: 22, backgroundColor: colors.success, transform: [{ rotate: '-9deg' }] },
  cueText: { fontSize: 18, fontWeight: '800', color: colors.card },
});
