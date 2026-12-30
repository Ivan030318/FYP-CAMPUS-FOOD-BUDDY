import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfilePortrait } from '../../components/ProfilePortrait';
import { ink, people, rule } from '../../theme/people';
import { DiningBadges } from '../../components/DiningBadges';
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

  const about = [profile.age ? String(profile.age) : '', profile.gender?.trim(), profile.course?.trim()].filter(Boolean).join(' · ');
  const mealTimes = profile.available_meal_times.map(formatMealTime).join(', ');
  const foods = profile.food_preferences.map(food => food === 'No Specific Preference' ? 'No preference' : food).join(', ');
  const edit = () => navigation.navigate('EditProfile');

  return <ScrollView style={people.screen} showsVerticalScrollIndicator={false}
    contentContainerStyle={[styles.container, { paddingTop: insets.top + 8 }]}>
    <View style={people.header}>
      <Text accessibilityRole="header" style={people.title}>Profile</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => navigation.navigate('Settings')}
        style={({ pressed }) => [people.icon, styles.settings, pressed && people.pressed]}>
        <Ionicons name="settings-outline" size={22} color={ink} />
      </Pressable>
    </View>
    {verificationFailed && !emailVerified ? (
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Settings')} style={styles.emailIssue}>
        <Text style={styles.emailIssueText}>We couldn’t send your verification email. Tap to resend it in Settings.</Text>
      </Pressable>
    ) : null}

    <View style={styles.identity}>
      <ProfilePortrait uid={profile.user_id} name={profile.display_name} size={108} />
      <Text style={people.name}>{profile.display_name}</Text>
      {about ? <Text style={people.meta}>{about}</Text> : null}
      {profile.bio?.trim() ? <Text style={people.bio}>{profile.bio.trim()}</Text> : null}
      <Pressable accessibilityRole="button" onPress={edit}
        style={({ pressed }) => [styles.edit, pressed && people.pressed]}>
        <Text style={styles.editLabel}>Edit profile</Text>
      </Pressable>
    </View>
    <DiningBadges uid={profile.user_id} summary />

    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>Dining preferences</Text>
      <Detail icon="time-outline" label="Meal times" value={mealTimes} onEdit={edit} />
      <Detail icon="restaurant-outline" label="Food" value={foods} onEdit={edit} />
      <Detail icon="location-outline" label="Usual spot" value={profile.dining_location.trim()} onEdit={edit} />
    </View>
    <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Offers', { wallet: true })}
      style={({ pressed }) => [styles.row, styles.history, pressed && people.pressed]}>
      <Ionicons name="ticket-outline" size={19} color={ink} />
      <Text style={styles.historyLabel}>My coupons</Text>
      <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
    </Pressable>
    <Pressable accessibilityRole="button" onPress={() => navigation.navigate('DiningHistory')}
      style={({ pressed }) => [styles.row, styles.history, pressed && people.pressed]}>
      <Ionicons name="calendar-outline" size={19} color={ink} />
      <Text style={styles.historyLabel}>Dining history</Text>
      <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
    </Pressable>
  </ScrollView>;
}

function Detail({ icon, label, value, onEdit }: { icon: Icon; label: string; value: string; onEdit: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityHint="Edit dining preferences" onPress={onEdit}
    style={({ pressed }) => [styles.row, pressed && people.pressed]}>
    <Ionicons name={icon} size={18} color={colors.textMuted} />
    <Text style={styles.label}>{label}</Text>
    <Text style={[styles.value, !value && styles.unset]}>{value || 'Add preference'}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: 520, paddingHorizontal: 24, paddingBottom: 28, alignSelf: 'center' },
  settings: { marginRight: -10 },
  emailIssue: { backgroundColor: colors.warningSoft, borderRadius: 12, padding: 14, marginTop: 12 },
  emailIssueText: { color: colors.text, fontWeight: '600', lineHeight: 20 },
  identity: { alignItems: 'center', paddingTop: 18 },
  edit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, marginTop: 4 },
  editLabel: { fontSize: 15, fontWeight: '600', color: colors.primaryDark },
  section: { borderTopWidth: 1, borderColor: rule, marginTop: 8, paddingTop: 22, paddingBottom: 12 },
  sectionTitle: { fontWeight: '600', fontSize: 17, color: ink, letterSpacing: -0.35, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11, minHeight: 46 },
  label: { color: colors.textMuted, fontSize: 15, maxWidth: '35%' },
  value: { flex: 1, textAlign: 'right', color: ink, fontSize: 15, lineHeight: 21 },
  unset: { color: colors.primaryDark },
  history: { borderTopWidth: 1, borderColor: rule, minHeight: 60 },
  historyLabel: { flex: 1, color: ink, fontSize: 16, fontWeight: '500' },
});
