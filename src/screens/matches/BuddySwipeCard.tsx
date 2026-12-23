import React from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GestureDetector } from 'react-native-gesture-handler';
import type { MatchCandidate } from '../../services/matchService';
import { colors } from '../../theme/colors';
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
  onProfile: () => void;
};

export function BuddySwipeCard({ candidate, next, height, compact, busy, swipe, onProfile }: Props) {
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
      const { profile } = item;
      const highlights = getHighlights(item);
      return <Animated.View key={profile.user_id}
        pointerEvents={behind ? 'none' : 'auto'} accessibilityElementsHidden={behind}
        importantForAccessibility={behind ? 'no-hide-descendants' : 'auto'} aria-hidden={behind}
        style={[styles.shell, behind ? [styles.back, back] : front]}>
        <Pressable disabled={behind || busy} accessibilityRole="button"
          accessibilityLabel={[`View ${profile.display_name}'s profile`, profile.age, profile.dining_location,
            item.previousChatId && 'Dined together before', highlights.meal.label, highlights.food,
            `${item.score}% match`].filter(Boolean).join('. ')}
          accessibilityHint={item.previousChatId ? 'Swipe right to open your chat.' : 'Tap for the full profile. Swipe left to skip or right to send an invite.'}
          onPress={event => { if (canOpen(event)) onProfile(); }}
          style={styles.card}>
          <BuddyCover uid={profile.user_id} name={profile.display_name} height={height} />
          <BuddyDetails candidate={item} compact={compact} highlights={highlights} />
        </Pressable>
        {!behind ? <>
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
    <Action label="Undo" hint="Undo last skip" icon="arrow-undo-outline"
      onPress={() => { if (canAct()) onUndo?.(); }} disabled={busy || !onUndo} iconOnly />
    <Action label="Skip" hint={`Skip ${name}`} icon="close" onPress={() => void choose(-1)} disabled={busy} />
    <Action label={busy ? 'Sending…' : returning ? 'Chat' : 'Invite'}
      hint={returning ? `Open chat with ${name}` : `Send a buddy invite to ${name}`}
      icon={returning ? 'chatbubble-outline' : 'paper-plane-outline'}
      onPress={() => void choose(1)} disabled={busy} primary busy={busy} />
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
      <Text style={styles.score} maxFontSizeMultiplier={1.25}>{candidate.score}% match</Text>
    </View>
    {profile.course?.trim() ? <Text style={styles.course} numberOfLines={1}>{profile.course.trim()}</Text> : null}
    {profile.bio?.trim() ? <Text style={styles.bio} numberOfLines={compact ? 2 : 3}>{profile.bio.trim()}</Text> : null}
    <View style={styles.highlights}>
      {candidate.previousChatId ? <Detail icon="chatbubbles-outline" text="Dined together before" /> : null}
      <Detail icon={meal.icon} text={meal.label} />
      {food ? <Detail icon="restaurant-outline" text={food} /> : null}
      {spot ? <Detail icon="location-outline" text={(sameDiningLocation ? 'Same spot · ' : '') + spot} /> : null}
    </View>
    <View style={styles.more}>
      <Text style={styles.link}>View profile</Text>
      <Ionicons name="chevron-forward" size={14} color={colors.primary} />
    </View>
  </View>;
}

function Detail({ icon, text }: { icon: IconName; text: string }) {
  return <View style={styles.detail}>
    <Ionicons name={icon} size={17} color={colors.textMuted} />
    <Text style={styles.detailText} numberOfLines={2}>{text}</Text>
  </View>;
}

function Action({ icon, label, hint, onPress, disabled, primary, iconOnly, busy }: {
  icon: IconName; label: string; hint: string; onPress: () => void;
  disabled: boolean; primary?: boolean; iconOnly?: boolean; busy?: boolean;
}) {
  return <Pressable accessibilityLabel={hint} accessibilityRole="button" accessibilityState={{ disabled, busy }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.control, iconOnly && styles.iconOnly, primary && styles.invite,
      pressed && styles.pressed, disabled && !busy && styles.disabled]}>
    {busy ? <ActivityIndicator color={colors.card} /> :
      <Ionicons name={icon} size={20} color={primary ? colors.card : colors.text} />}
    {!iconOnly ? <Text style={[styles.actionLabel, primary && styles.inviteLabel]}>{label}</Text> : null}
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
  deck: { width: '100%', alignSelf: 'center', ...(Platform.OS === 'web' ? { touchAction: 'pan-y' as const } : {}) },
  shell: { backgroundColor: colors.card, borderRadius: 18 },
  back: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  card: { backgroundColor: colors.card, borderRadius: 18 },
  details: { paddingTop: 19, paddingHorizontal: 2 },
  compactDetails: { paddingTop: 12 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, color: colors.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.7 },
  smallName: { fontSize: 23 },
  age: { fontWeight: '400' },
  score: { fontSize: 14, fontWeight: '600', color: colors.primary },
  course: { fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 3 },
  bio: { fontSize: 16, lineHeight: 22, color: colors.text, marginTop: 12 },
  highlights: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 10, marginTop: 16 },
  detail: { flexDirection: 'row', gap: 6, alignItems: 'center', maxWidth: '100%' },
  detailText: { flexShrink: 1, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 15, minHeight: 28 },
  link: { fontWeight: '600', fontSize: 14, color: colors.primary },
  actions: { flexDirection: 'row', alignSelf: 'center', width: '100%', maxWidth: 560, paddingHorizontal: 20,
    gap: 10, paddingTop: 10, paddingBottom: 18 },
  compactActions: { paddingTop: 4, paddingBottom: 10, gap: 8 },
  control: { flex: 1, minHeight: 50, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 13,
    flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  iconOnly: { flex: 0, width: 50, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  invite: { backgroundColor: colors.primary },
  actionLabel: { fontSize: 16, fontWeight: '600', color: colors.text, flexShrink: 1 },
  inviteLabel: { color: colors.card },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  cue: { position: 'absolute', top: 19, flexDirection: 'row', gap: 7, alignItems: 'center',
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9 },
  skipCue: { right: 18, backgroundColor: '#242631', transform: [{ rotate: '8deg' }] },
  sendCue: { left: 18, backgroundColor: colors.primary, transform: [{ rotate: '-8deg' }] },
  ready: { position: 'absolute', top: -5, right: -6, borderRadius: 12, backgroundColor: '#006256' },
  cueText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
});
