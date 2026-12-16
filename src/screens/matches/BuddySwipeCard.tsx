import React from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GestureDetector } from 'react-native-gesture-handler';
import type { MatchCandidate } from '../../services/matchService';
import { formatMealTime } from '../../types';
import { BuddyCover } from './BuddyCover';
import type { useBuddySwipe } from './useBuddySwipe';

type SwipeProps = {
  compact: boolean;
  busy: boolean;
  swipe: ReturnType<typeof useBuddySwipe>;
};

type Props = SwipeProps & {
  candidate: MatchCandidate;
  next?: MatchCandidate;
  remaining: number;
  showCount: boolean;
  onProfile: () => void;
};

export function BuddySwipeCard({ candidate, next, compact, busy, remaining, showCount, swipe, onProfile }: Props) {
  const { x, y, pan, setWidth, threshold, canOpen } = swipe;
  const rotate = x.interpolate({ inputRange: [-260, 0, 260], outputRange: ['-7deg', '0deg', '7deg'], extrapolate: 'clamp' });
  const movement = (rest: number, revealed: number) => x.interpolate({
    inputRange: [-threshold * 2, 0, threshold * 2], outputRange: [revealed, rest, revealed], extrapolate: 'clamp',
  });
  const back = {
    transform: [{ translateY: movement(10, 0) }, { scale: movement(0.94, 1) }],
    opacity: movement(0.65, 1),
  };
  const front = { transform: [{ translateX: x }, { translateY: y }, { rotate }] };

  const deck = <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={styles.deck}>
    {(next ? [next, candidate] : [candidate]).map(item => {
      const behind = item !== candidate;
      const { profile, sharedMealTimes, sharedFoodPreferences } = item;
      return <Animated.View key={profile.user_id}
        pointerEvents={behind ? 'none' : 'auto'} accessibilityElementsHidden={behind}
        importantForAccessibility={behind ? 'no-hide-descendants' : 'auto'} aria-hidden={behind}
        style={[styles.shell, behind ? [styles.back, back] : front]}>
        <Pressable disabled={behind || busy} accessibilityRole="button"
          accessibilityLabel={[`View ${profile.display_name}'s profile`, profile.course, profile.bio, profile.dining_location,
            sharedMealTimes.length ? 'Meals in common: ' + sharedMealTimes.map(formatMealTime).join(', ') : '',
            sharedFoodPreferences.length ? 'Food in common: ' + sharedFoodPreferences.join(', ') : '',
            `${item.score}% match`, `${remaining} remaining`].filter(Boolean).join('. ')}
          accessibilityHint="Tap for the full profile. Swipe left to skip or right to send an invite."
          onPress={event => { if (canOpen(event)) onProfile(); }}
          style={styles.card}>
          <BuddyCover candidate={item} small={compact} />
          <BuddyDetails candidate={item} compact={compact} />
        </Pressable>
        {!behind ? <>
          {showCount ? <Animated.View pointerEvents="none" accessibilityElementsHidden aria-hidden
            importantForAccessibility="no-hide-descendants" style={[styles.counter, { opacity: swipe.restingOpacity }]}>
            <Ionicons name="layers-outline" size={14} color="#FFFFFF" />
            <Text style={styles.count}>{remaining} left</Text>
          </Animated.View> : null}
          <SwipeCue x={x} threshold={threshold} invite={false} />
          <SwipeCue x={x} threshold={threshold} invite />
        </> : null}
      </Animated.View>;
    })}
  </View>;
  return <GestureDetector gesture={pan} touchAction="pan-y">{deck}</GestureDetector>;
}

export function BuddyActions({ name, busy, compact, swipe, onUndo }: SwipeProps & { name: string; onUndo?: () => void }) {
  const { choose, canAct } = swipe;
  return <View style={[styles.actions, compact && styles.compactActions]}>
    <Action label="Skip" hint={`Skip ${name}`} icon="close" onPress={() => void choose(-1)} disabled={busy} compact={compact} />
    <Action label="Undo" hint="Undo last skip" icon="arrow-undo-outline" onPress={() => { if (canAct()) onUndo?.(); }}
      disabled={busy || !onUndo} compact={compact} secondary />
    <Action label={busy ? 'Sending…' : 'Invite'} hint={`Send a buddy invite to ${name}`} icon="paper-plane"
      onPress={() => void choose(1)} disabled={busy} compact={compact} primary busy={busy} />
  </View>;
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function mealIcon(meal: string): IconName {
  switch (meal) {
    case 'Breakfast': case 'Brunch': return 'partly-sunny-outline';
    case 'Dinner': case 'Supper': return 'moon-outline';
    case 'Tea Break / Afternoon Snack': return 'cafe-outline';
    default: return 'sunny-outline';
  }
}

function BuddyDetails({ candidate, compact }: Pick<Props, 'candidate' | 'compact'>) {
  const { profile, sharedMealTimes, sharedFoodPreferences, sameDiningLocation } = candidate;
  const shared = [...new Set(sharedMealTimes)];
  const foods = sharedFoodPreferences.filter(food => food !== 'No Specific Preference');
  const meals = shared.length || foods.length ? shared : profile.available_meal_times ?? [];
  const spot = profile.dining_location?.trim();
  const bio = profile.bio?.trim();
  const about = profile.food_preferences?.filter(food => food !== 'No Specific Preference' && !foods.includes(food)).join(' · ');
  return <View style={[styles.details, compact && styles.compactDetails]}>
    <View style={styles.identity}>
      <Text numberOfLines={2} style={[styles.name, compact && styles.smallName]}>
        {profile.display_name}{profile.age ? <Text style={styles.age}>, {profile.age}</Text> : null}
      </Text>
      <Ionicons name="chevron-forward" size={19} color="#828691" />
    </View>
    {profile.course ? <Text style={styles.course} numberOfLines={1}>{profile.course}</Text> : null}
    {bio || (about && meals.length) ? <Text style={[styles.bio, compact && styles.smallBio]}
      numberOfLines={compact ? 2 : 3}>{bio || about}</Text> : null}
    {spot ? <View style={[styles.location, compact && styles.tight]}>
      <Ionicons name="location-outline" size={16} color="#656B79" />
      <Text numberOfLines={1} style={styles.spot}>{sameDiningLocation ? 'Same spot · ' : ''}{spot}</Text>
    </View> : null}
    {meals.length || foods.length ? <View style={[styles.meals, compact && styles.smallMeals]}>
      <Text style={[styles.section, compact && styles.smallSection]}>{shared.length || foods.length ? 'In common' : 'Usual meal times'}</Text>
      {meals.length ? <PreferenceRow values={meals.map(formatMealTime)} icon={mealIcon(meals[0])} compact={compact} /> : null}
      {foods.length ? <PreferenceRow values={foods} icon="restaurant-outline" compact={compact} food /> : null}
    </View> : null}
  </View>;
}

function PreferenceRow({ values, icon, compact, food }: { values: string[]; icon: IconName; compact: boolean; food?: boolean }) {
  return <View style={[styles.preference, compact && styles.smallPreference]}>
    <View style={[styles.symbol, food && styles.foodSymbol, compact && styles.smallSymbol]}>
      <Ionicons name={icon} size={compact ? 15 : 17} color={food ? '#006256' : '#B34A18'} />
    </View>
    <Text style={styles.preferenceText} numberOfLines={1}>{values.slice(0, 2).join('  ·  ')}</Text>
    {values.length > 2 ? <Text style={styles.extra}>+{values.length - 2}</Text> : null}
  </View>;
}

function Action({ icon, label, hint, onPress, disabled, compact, primary, secondary, busy }: {
  icon: IconName; label: string; hint: string; onPress: () => void;
  compact: boolean; disabled: boolean; primary?: boolean; secondary?: boolean; busy?: boolean;
}) {
  const size = secondary ? 46 : compact ? 52 : 62;
  return <Pressable accessibilityLabel={hint} accessibilityRole="button" accessibilityState={{ disabled, busy }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.control, pressed && styles.pressed, disabled && !busy && styles.disabled]}>
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }, primary && styles.invite]}>
      {busy ? <ActivityIndicator color="white" /> :
        <Ionicons name={icon} size={primary ? 25 : secondary ? 22 : 32}
          color={primary ? '#FFFFFF' : secondary ? '#626879' : '#252731'} />}
    </View>
    <View style={styles.caption}>
      {!primary && !secondary ? <Ionicons name="arrow-back" size={14} color="#545864" /> : null}
      <Text style={[styles.actionLabel, primary && styles.inviteLabel]}>{label}</Text>
      {primary && !busy ? <Ionicons name="arrow-forward" size={14} color="#BC2544" /> : null}
    </View>
  </Pressable>;
}

function SwipeCue({ x, threshold, invite }: { x: Animated.Value; threshold: number; invite: boolean }) {
  const opacity = x.interpolate({
    inputRange: invite ? [6, threshold] : [-threshold, -6], outputRange: invite ? [0, 1] : [1, 0], extrapolate: 'clamp',
  });
  return <Animated.View pointerEvents="none" accessibilityElementsHidden aria-hidden
    importantForAccessibility="no-hide-descendants"
    style={[styles.cue, invite ? styles.sendCue : styles.skipCue, { opacity }]}>
    <Ionicons name={invite ? 'paper-plane' : 'close'} size={18} color="#FFFFFF" />
    <Text style={styles.cueText}>{invite ? 'Invite' : 'Skip'}</Text>
  </Animated.View>;
}

const styles = StyleSheet.create({
  deck: { width: '100%', flexGrow: 1, ...(Platform.OS === 'web' ? { touchAction: 'pan-y' as const } : {}) },
  shell: { flexGrow: 1, backgroundColor: '#FFFFFF', borderRadius: 26, shadowColor: '#1C2033', shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.10, elevation: 4 },
  back: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', elevation: 1 },
  card: { flexGrow: 1, overflow: 'hidden', borderRadius: 26, backgroundColor: '#FFFFFF' },
  counter: { position: 'absolute', right: 14, top: 14, flexDirection: 'row', gap: 5, alignItems: 'center',
    paddingVertical: 6, paddingHorizontal: 11, borderRadius: 16, backgroundColor: '#171C2CC9' },
  count: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  details: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 22 },
  compactDetails: { paddingHorizontal: 16, paddingTop: 5, paddingBottom: 14 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, color: '#191B22', fontSize: 27, fontWeight: '800', letterSpacing: -0.75 },
  smallName: { fontSize: 23 },
  age: { fontWeight: '500' },
  course: { color: '#626875', fontSize: 14, lineHeight: 19, marginTop: 3 },
  bio: { fontSize: 16, lineHeight: 23, marginTop: 15, color: '#282B33' },
  smallBio: { fontSize: 15, lineHeight: 20, marginTop: 8 },
  location: { flexDirection: 'row', gap: 5, alignItems: 'center', marginTop: 12 },
  tight: { marginTop: 6 },
  spot: { fontSize: 13, color: '#656B79', flexShrink: 1, lineHeight: 18 },
  meals: { paddingTop: 18 },
  smallMeals: { paddingTop: 10 },
  section: { color: '#22242D', fontWeight: '700', fontSize: 15, letterSpacing: -0.15,
    paddingTop: 13, borderTopWidth: 1, borderTopColor: '#EEEFF3' },
  smallSection: { paddingTop: 8, fontSize: 14 },
  preference: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 8 },
  smallPreference: { marginTop: 5, gap: 7 },
  symbol: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF0E5' },
  foodSymbol: { backgroundColor: '#DFF6EE' },
  smallSymbol: { width: 24, height: 24 },
  preferenceText: { color: '#363B48', fontSize: 14, fontWeight: '500', flexShrink: 1 },
  extra: { fontSize: 13, fontWeight: '600', color: '#646B76' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 20, alignItems: 'flex-end', paddingTop: 4, paddingBottom: 16 },
  compactActions: { paddingTop: 0, paddingBottom: 10, gap: 10 },
  control: { width: 78, alignItems: 'center', gap: 6 },
  circle: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#E7E9EE', shadowColor: '#1B2749',
    shadowOffset: { width: 0, height: 3 }, shadowRadius: 6, shadowOpacity: 0.07, elevation: 2 },
  invite: { backgroundColor: '#EF3653', borderColor: '#EF3653', shadowColor: '#C62449', shadowOpacity: 0.22 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionLabel: { fontSize: 13, fontWeight: '600', color: '#545864' },
  inviteLabel: { color: '#BC2544' },
  pressed: { transform: [{ scale: 0.94 }] },
  disabled: { opacity: 0.45 },
  cue: { position: 'absolute', top: 19, flexDirection: 'row', gap: 7, alignItems: 'center',
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9 },
  skipCue: { right: 18, backgroundColor: '#242631', transform: [{ rotate: '8deg' }] },
  sendCue: { left: 18, backgroundColor: '#DD2549', transform: [{ rotate: '-8deg' }] },
  cueText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
});
