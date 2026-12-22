import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileAvatar } from '../../components/ProfilePhoto';
import { DiningBadges } from '../../components/DiningBadges';
import { ScreenHeading } from '../../components/ScreenHeading';
import { useAuth } from '../../context/AuthContext';
import type { ProfileStackParamList } from '../../navigation/MainTabs';
import { colors } from '../../theme/colors';
import { formatMealTime } from '../../types';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileHome'>;
type Icon = React.ComponentProps<typeof Ionicons>['name'];

export default function ProfileScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { profile, verificationFailed, emailVerified } = useAuth();
  if (!profile) return null;

  const about = [profile.age ? `${profile.age} years old` : '', profile.gender?.trim(), profile.course?.trim()].filter(Boolean).join(' · ');
  const mealTimes = profile.available_meal_times.map(formatMealTime).join(', ');
  const foods = profile.food_preferences.map(food => food === 'No Specific Preference' ? 'No preference' : food).join(', ');
  const diningSpot = profile.dining_location.trim();

  return <ScrollView style={styles.screen} contentContainerStyle={[styles.container, { paddingTop: insets.top + 18 }]}>
    <ScreenHeading title="Profile" icon="person-outline" right={
      <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => navigation.navigate('Settings')}
        style={({ pressed }) => [styles.settings, pressed && styles.pressed]}>
        <Ionicons name="settings-outline" size={22} color={colors.primaryDark} />
      </Pressable>
    } />

    {verificationFailed && !emailVerified ? (
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Settings')} style={styles.emailIssue}>
        <Text style={styles.emailIssueText}>We couldn’t send your verification email. Tap to resend it in Settings.</Text>
      </Pressable>
    ) : null}
    <View style={styles.identity}>
      <View pointerEvents="none" style={styles.ring} />
      <View style={styles.identityRow}>
        <ProfileAvatar uid={profile.user_id} name={profile.display_name} size={62} />
        <View style={styles.identityText}>
          <Text style={styles.name}>{profile.display_name}</Text>
          {about ? <Text style={styles.metadata}>{about}</Text> : null}
        </View>
      </View>
      {profile.bio?.trim() ? <Text style={styles.bio}>{profile.bio.trim()}</Text> : null}
      <View style={styles.stats}><DiningBadges uid={profile.user_id} light /></View>
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('EditProfile')}
        style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
        <Ionicons name="pencil-outline" size={15} color={colors.navy} />
        <Text style={styles.editLabel}>Edit profile</Text>
      </Pressable>
    </View>

    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>Dining preferences</Text>
      <Detail icon="time-outline" label="Meal times" value={mealTimes || 'Not set'} />
      <Detail icon="restaurant-outline" label="Food preferences" value={foods || 'Not set'} />
      {diningSpot ? <Detail icon="location-outline" label="Usual dining spot" value={diningSpot} /> : null}
    </View>

    <Pressable accessibilityRole="button" onPress={() => navigation.navigate('DiningHistory')}
      style={({ pressed }) => [styles.history, pressed && styles.pressed]}>
      <View style={styles.iconCell}><Ionicons name="calendar-outline" size={18} color={colors.primary} /></View>
      <Text style={styles.historyLabel}>Dining history</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  </ScrollView>;
}

function Detail({ icon, label, value }: { icon: Icon; label: string; value: string }) {
  return <View style={styles.detail}>
    <View style={styles.iconCell}><Ionicons name={icon} size={17} color={colors.textMuted} /></View>
    <View style={styles.detailText}><Text style={styles.label}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>
  </View>;
}

const styles = StyleSheet.create({
  emailIssue: { backgroundColor: colors.warningSoft, borderRadius: 12, padding: 14, marginBottom: 12 },
  emailIssueText: { color: colors.text, fontWeight: '600', lineHeight: 20 },
  screen: { flex: 1, backgroundColor: colors.background },
  container: { width: '100%', maxWidth: 880, paddingHorizontal: 18, paddingBottom: 28, alignSelf: 'center' },
  settings: { width: 44, height: 44, borderRadius: 11, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center' },
  identity: { backgroundColor: colors.navy, borderRadius: 20, overflow: 'hidden', padding: 18, marginTop: 13, marginBottom: 14 },
  ring: { position: 'absolute', width: 200, height: 200, borderRadius: 100, top: -81, right: -59, borderWidth: 24, borderColor: '#33477D' },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identityText: { flex: 1, minWidth: 0 },
  name: { fontSize: 25, fontWeight: '800', letterSpacing: -0.7, color: colors.card },
  metadata: { fontSize: 13, lineHeight: 20, color: colors.heroInk, marginTop: 3 },
  bio: { fontSize: 14, lineHeight: 21, color: colors.card, marginTop: 11 },
  stats: { marginTop: 12 },
  edit: { minHeight: 44, borderRadius: 10, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
    gap: 6, paddingHorizontal: 12, marginTop: 13, backgroundColor: colors.highlight },
  editLabel: { fontSize: 13, fontWeight: '800', color: colors.navy },
  section: { backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 15, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text, paddingTop: 13, paddingBottom: 8 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 9, borderTopWidth: 1, borderColor: colors.border },
  iconCell: { width: 27, alignItems: 'center', justifyContent: 'center' },
  detailText: { flex: 1, minWidth: 0 },
  label: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  detailValue: { fontSize: 14, lineHeight: 19, color: colors.text, marginTop: 2 },
  history: { flexDirection: 'row', alignItems: 'center', minHeight: 51, gap: 9, marginTop: 12, paddingHorizontal: 15,
    backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  historyLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  pressed: { opacity: 0.65 },
});
