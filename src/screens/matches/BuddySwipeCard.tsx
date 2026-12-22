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
  height: number;
  candidate: MatchCandidate;
  next?: MatchCandidate;
  remaining: number;
  showCount: boolean;
  onProfile: () => void;
};

export function BuddySwipeCard({ candidate, next, height, compact, busy, remaining, showCount, swipe, onProfile }: Props) {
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

  const deck = <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={[styles.deck, { minHeight: height }]}>
    {(next ? [next, candidate] : [candidate]).map(item => {
      const behind = item !== candidate;
      const { profile } = item;
      const highlights = getHighlights(item);
      return <Animated.View key={profile.user_id}
        pointerEvents={behind ? 'none' : 'auto'} accessibilityElementsHidden={behind}
        importantForAccessibility={behind ? 'no-hide-descendants' : 'auto'} aria-hidden={behind}
        style={[styles.shell, behind ? [styles.back, back] : front]}>
        <Pressable disabled={behind || busy} accessibilityRole="button"
          accessibilityLabel={[`View ${profile.display_name}'s profile`, profile.age, profile.dining_location,
            item.previousChatId && 'Dined together before', highlights.meal.label, highlights.food,
            `${item.score}% match`, `${remaining} remaining`].filter(Boolean).join('. ')}
          accessibilityHint={item.previousChatId ? 'Swipe right to open your chat.' : 'Tap for the full profile. Swipe left to skip or right to send an invite.'}
          onPress={event => { if (canOpen(event)) onProfile(); }}
          style={styles.card}>
          <BuddyCover uid={profile.user_id} name={profile.display_name} small={compact} />
          <BuddyDetails candidate={item} compact={compact} highlights={highlights} />
        </Pressable>
        {!behind ? <>
          {showCount ? <Animated.View pointerEvents="none" accessibilityElementsHidden aria-hidden
            importantForAccessibility="no-hide-descendants" style={[styles.badges, { opacity: swipe.restingOpacity }]}>
            <View style={[styles.badge, styles.match]}>
              <Ionicons name="sparkles" size={14} color="#DB3853" />
              <Text style={styles.score} maxFontSizeMultiplier={1.3}>{item.score}% match</Text>
            </View>
            <View style={[styles.badge, styles.counter]}>
              <Ionicons name="layers-outline" size={14} color="#FFFFFF" />
              <Text style={styles.count} maxFontSizeMultiplier={1.3}>{remaining} left</Text>
            </View>
          </Animated.View> : null}
          <SwipeCue x={x} ready={swipe.ready} threshold={threshold} invite={false} />
          <SwipeCue x={x} ready={swipe.ready} threshold={threshold} invite returning={!!item.previousChatId} />
        </> : null}
      </Animated.View>;
    })}
  </View>;
  return <GestureDetector gesture={pan} touchAction="pan-y">{deck}</GestureDetector>;
}

export function BuddyActions({ returning, name, busy, compact, swipe, onUndo }: SwipeProps & { returning: boolean; name: string; onUndo?: () => void }) {
  const { choose, canAct } = swipe;
  return <View style={[styles.actions, compact && styles.compactActions]}>
    <Action label="Skip" hint={`Skip ${name}`} icon="close" onPress={() => void choose(-1)} disabled={busy} compact={compact} />
    <Action label="Undo" hint="Undo last skip" icon="arrow-undo-outline" onPress={() => { if (canAct()) onUndo?.(); }}
      disabled={busy || !onUndo} compact={compact} secondary />
    <Action label={busy ? 'Sending…' : returning ? 'Chat' : 'Invite'} hint={returning ? `Open chat with ${name}` : `Send a buddy invite to ${name}`} icon={returning ? 'chatbubble' : 'paper-plane'}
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

function getHighlights({ sharedMealTimes, sharedFoodPreferences }: MatchCandidate) {
  const food = sharedFoodPreferences[0];
  const meals = [...new Set(sharedMealTimes)].slice(0, food ? 1 : 2);
  const meal = meals.length
    ? { icon: mealIcon(meals[0]), label: meals.map(formatMealTime).join(' · ') }
    : { icon: 'time-outline' as const, label: 'Times differ' };
  return { meal, food };
}

function BuddyDetails({ candidate, compact, highlights }: Pick<Props, 'candidate' | 'compact'> & {
  highlights: ReturnType<typeof getHighlights>;
}) {
  const { profile, sameDiningLocation } = candidate;
  const { meal, food } = highlights;
  const spot = profile.dining_location?.trim();
  return <View style={[styles.details, compact && styles.compactDetails]}>
    <View style={styles.identity}>
      <Text numberOfLines={1} style={[styles.name, compact && styles.smallName]}>
        {profile.display_name}{profile.age ? <Text style={styles.age}>, {profile.age}</Text> : null}
      </Text>
      <Ionicons name="chevron-forward" size={19} color="#828691" />
    </View>
    {candidate.previousChatId ? <View style={styles.location}>
      <Ionicons name="restaurant-outline" size={15} color="#006256" />
      <Text numberOfLines={1} style={[styles.spot, styles.foodText]}>Dined together before</Text>
    </View> : spot ? <View style={styles.location}>
      <Ionicons name="location-outline" size={15} color="#656B79" />
      <Text numberOfLines={1} style={styles.spot}>{sameDiningLocation ? 'Same spot · ' : ''}{spot}</Text>
    </View> : null}
    <View style={[styles.highlights, compact && styles.tight]}>
      <View style={styles.meal}>
        <Ionicons name={meal.icon} size={15} color="#A64918" />
        <Text style={styles.mealText} numberOfLines={1}>{meal.label}</Text>
      </View>
      {food ? <View style={[styles.meal, styles.food]}>
        <Ionicons name="restaurant-outline" size={14} color="#006256" />
        <Text style={[styles.mealText, styles.foodText]} numberOfLines={1}>{food}</Text>
      </View> : null}
    </View>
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

function SwipeCue({ x, ready, threshold, invite, returning }: { returning?: boolean; x: Animated.Value; ready: Animated.Value; threshold: number; invite: boolean }) {
  const opacity = x.interpolate({
    inputRange: invite ? [6, threshold] : [-threshold, -6], outputRange: invite ? [0, 1] : [1, 0], extrapolate: 'clamp',
  });
  return <Animated.View pointerEvents="none" accessibilityElementsHidden aria-hidden
    importantForAccessibility="no-hide-descendants"
    style={[styles.cue, invite ? styles.sendCue : styles.skipCue, { opacity }]}>
    <Ionicons name={invite ? returning ? 'chatbubble' : 'paper-plane' : 'close'} size={18} color="#FFFFFF" />
    <Text style={styles.cueText}>{invite ? returning ? 'Chat' : 'Invite' : 'Skip'}</Text>
    <Animated.View style={[styles.ready, { opacity: ready }]}>
      <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
    </Animated.View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  deck: { width: '90%', maxWidth: 308, alignSelf: 'center', ...(Platform.OS === 'web' ? { touchAction: 'pan-y' as const } : {}) },
  shell: { flexGrow: 1, backgroundColor: '#FFFFFF', borderRadius: 22, shadowColor: '#1C2033', shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.10, elevation: 4 },
  back: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', elevation: 1 },
  card: { flexGrow: 1, overflow: 'hidden', borderRadius: 22, backgroundColor: '#FFFFFF' },
  badges: { position: 'absolute', left: 12, right: 12, top: 12, flexDirection: 'row', justifyContent: 'space-between' },
  badge: { flexDirection: 'row', gap: 5, alignItems: 'center', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 16 },
  match: { backgroundColor: '#FFFFFFF5' },
  score: { fontSize: 12, fontWeight: '700', color: '#BC2544' },
  counter: { backgroundColor: '#171C2CD9' },
  count: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  details: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 16 },
  compactDetails: { paddingHorizontal: 15, paddingTop: 9, paddingBottom: 12 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, color: '#191B22', fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  smallName: { fontSize: 20 },
  age: { fontWeight: '500' },
  location: { flexDirection: 'row', gap: 4, alignItems: 'center', marginTop: 4 },
  spot: { fontSize: 13, color: '#656B79', flexShrink: 1, lineHeight: 18 },
  highlights: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  tight: { marginTop: 8 },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1, backgroundColor: '#FFF0E5',
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  mealText: { fontSize: 13, lineHeight: 16, fontWeight: '600', color: '#934112', flexShrink: 1 },
  food: { backgroundColor: '#E1F5EF' },
  foodText: { color: '#006256' },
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
  ready: { position: 'absolute', top: -5, right: -6, borderRadius: 12, backgroundColor: '#006256' },
  cueText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
});
