import React from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GestureDetector } from 'react-native-gesture-handler';
import type { MatchCandidate } from '../../services/matchService';
import { colors } from '../../theme/colors';
import { formatMealTime } from '../../types';
import { ProfilePortrait } from '../../components/ProfilePortrait';
import { ink, people, rule } from '../../theme/people';
import type { useBuddySwipe } from './useBuddySwipe';

type SwipeProps = {
  compact: boolean;
  busy: boolean;
  swipe: ReturnType<typeof useBuddySwipe>;
};

type Props = SwipeProps & {
  portraitSize: number;
  candidate: MatchCandidate;
  next?: MatchCandidate;
  onProfile: () => void;
};

export function BuddySwipeCard({ candidate, next, portraitSize, compact, busy, swipe, onProfile }: Props) {
  const { x, y, pan, setWidth, threshold, canOpen } = swipe;
  const rotate = x.interpolate({ inputRange: [-260, 0, 260], outputRange: ['-7deg', '0deg', '7deg'], extrapolate: 'clamp' });
  const movement = (rest: number, revealed: number) => x.interpolate({
    inputRange: [-threshold * 2, 0, threshold * 2], outputRange: [revealed, rest, revealed], extrapolate: 'clamp',
  });
  const back = {
    transform: [{ translateY: movement(10, 0) }, { scale: movement(0.94, 1) }],
    opacity: movement(0, 1),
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
          accessibilityLabel={[`View ${profile.display_name}'s profile`, profile.age, profile.course, profile.bio, item.areaLabel, profile.dining_location,
            item.previousChatId && 'Dined together before', highlights.meal.label, highlights.food,
            `${item.score}% match`].filter(Boolean).join('. ')}
          accessibilityHint={item.previousChatId ? 'Swipe right to open your chat.' : 'Tap for the full profile. Swipe left to skip or right to send an invite.'}
          onPress={event => { if (canOpen(event)) onProfile(); }}
          style={[styles.card, compact && styles.compactCard]}>
          <ProfilePortrait uid={profile.user_id} name={profile.display_name} size={portraitSize} />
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
    <Action label="Skip" hint={`Skip ${name}`} icon="arrow-back" onPress={() => void choose(-1)} disabled={busy} />
    <Action label="Undo" hint="Undo last skip" icon="arrow-undo-outline"
      onPress={() => { if (canAct()) onUndo?.(); }} disabled={busy || !onUndo} iconOnly />
    <Action label={busy ? 'Sending…' : returning ? 'Chat' : 'Invite'}
      hint={returning ? `Open chat with ${name}` : `Send a buddy invite to ${name}`}
      icon={returning ? 'chatbubble-outline' : 'arrow-forward'}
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
  return <View style={styles.details}>
    <Text numberOfLines={2} style={[people.name, styles.name, compact && styles.smallName]}>
      {profile.display_name}{profile.age ? <Text>, {profile.age}</Text> : null}
    </Text>
    <Text style={people.meta} numberOfLines={2}>
      <Text style={styles.score}>{candidate.score}% match</Text>
      {'  ·  ' + candidate.areaLabel}
      {profile.course?.trim() ? '  ·  ' + profile.course.trim() : ''}
    </Text>
    {profile.bio?.trim() ? <Text style={[people.bio, styles.bio]} numberOfLines={2}>{profile.bio.trim()}</Text> : null}
    <View style={[styles.highlights, compact && styles.compactHighlights]}>
      {candidate.previousChatId ? <Detail icon="chatbubbles-outline" text="Dined together before" /> : null}
      <Detail icon={meal.icon} text={meal.label} />
      {food ? <Detail icon="restaurant-outline" text={food} /> : null}
      {spot ? <Detail icon="location-outline" text={(sameDiningLocation ? 'Same spot · ' : '') + spot} /> : null}
    </View>
    <View style={styles.more}>
      <Text style={styles.link}>View profile</Text>
      <Ionicons name="chevron-forward" size={13} color={colors.textMuted} />
    </View>
  </View>;
}

function Detail({ icon, text }: { icon: IconName; text: string }) {
  return <View style={styles.detail}>
    <Ionicons name={icon} size={16} color={colors.textMuted} />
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
      pressed && people.pressed, disabled && !busy && styles.disabled]}>
    {busy ? <ActivityIndicator color={colors.card} /> :
      <Ionicons name={icon} size={19} color={primary ? colors.card : ink} />}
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
  shell: { backgroundColor: colors.card, borderRadius: 24, borderWidth: 1, borderColor: rule,
    shadowColor: ink, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.045, shadowRadius: 10, elevation: 2 },
  back: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  card: { paddingTop: 24, paddingBottom: 14, paddingHorizontal: 18 },
  compactCard: { paddingTop: 16, paddingBottom: 8, paddingHorizontal: 12 },
  details: { alignItems: 'center', alignSelf: 'center', width: '100%', maxWidth: 288 },
  name: { fontSize: 25, marginTop: 12 },
  smallName: { fontSize: 23, marginTop: 9 },
  bio: { fontSize: 15, lineHeight: 21, marginTop: 10 },
  score: { color: colors.primaryDark, fontWeight: '600' },
  highlights: { width: '100%', maxWidth: 260, borderTopWidth: 1, borderColor: rule, marginTop: 18, paddingTop: 16, gap: 12 },
  compactHighlights: { marginTop: 12, paddingTop: 10, gap: 7 },
  detail: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  detailText: { flexShrink: 1, fontSize: 15, lineHeight: 20, color: ink },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, minHeight: 32 },
  link: { fontSize: 14, color: colors.textMuted },
  actions: { flexDirection: 'row', alignSelf: 'center', width: '100%', maxWidth: 408, paddingHorizontal: 24,
    gap: 8, paddingTop: 8, paddingBottom: 20 },
  compactActions: { paddingTop: 0, paddingBottom: 10, gap: 4, paddingHorizontal: 16 },
  control: { flex: 1, minHeight: 50, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 26,
    flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#CFCFCF' },
  iconOnly: { flex: 0, width: 46, borderWidth: 0 },
  invite: { backgroundColor: ink, borderColor: ink, flexDirection: 'row-reverse' },
  actionLabel: { fontSize: 16, fontWeight: '600', color: ink, flexShrink: 1, textAlign: 'center' },
  inviteLabel: { color: colors.card },
  disabled: { opacity: 0.35 },
  cue: { position: 'absolute', top: 19, flexDirection: 'row', gap: 7, alignItems: 'center',
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9 },
  skipCue: { right: 18, backgroundColor: '#242631', transform: [{ rotate: '8deg' }] },
  sendCue: { left: 18, backgroundColor: colors.primary, transform: [{ rotate: '-8deg' }] },
  ready: { position: 'absolute', top: -5, right: -6, borderRadius: 12, backgroundColor: '#006256' },
  cueText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
});
