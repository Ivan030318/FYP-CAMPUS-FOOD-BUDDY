import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileAvatar } from '../../components/ProfilePhoto';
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

  return <ScrollView style={styles.screen} showsVerticalScrollIndicator={false}
    contentContainerStyle={[styles.container, { paddingTop: insets.top + 8 }]}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>Profile</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => navigation.navigate('Settings')}
        style={({ pressed }) => [styles.settings, pressed && styles.pressed]}>
        <Ionicons name="settings-outline" size={23} color={colors.text} />
      </Pressable>
    </View>
    {verificationFailed && !emailVerified ? (
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Settings')} style={styles.emailIssue}>
        <Text style={styles.emailIssueText}>We couldn’t send your verification email. Tap to resend it in Settings.</Text>
      </Pressable>
    ) : null}

    <View style={styles.identity}>
      <ProfileAvatar uid={profile.user_id} name={profile.display_name} size={84} />
      <View style={styles.identityText}>
        <Text style={styles.name}>{profile.display_name}</Text>
        {about ? <Text style={styles.metadata}>{about}</Text> : null}
      </View>
    </View>
    {profile.bio?.trim() ? <Text style={styles.bio}>{profile.bio.trim()}</Text> : null}
    <DiningBadges uid={profile.user_id} style={styles.stats} />
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" onPress={edit}
        style={({ pressed }) => [styles.button, styles.edit, pressed && styles.pressed]}>
        <Ionicons name="pencil-outline" size={17} color={colors.card} />
        <Text style={[styles.buttonLabel, styles.editLabel]}>Edit profile</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('DiningHistory')}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Ionicons name="calendar-outline" size={17} color={colors.text} />
        <Text style={styles.buttonLabel}>Dining history</Text>
      </Pressable>
    </View>

    <Text accessibilityRole="header" style={styles.sectionTitle}>Dining preferences</Text>
    <Detail icon="time-outline" label="Meal times" value={mealTimes} onEdit={edit} />
    <Detail icon="restaurant-outline" label="Food" value={foods} onEdit={edit} />
    <Detail icon="location-outline" label="Usual spot" value={profile.dining_location.trim()} onEdit={edit} />
  </ScrollView>;
}

function Detail({ icon, label, value, onEdit }: { icon: Icon; label: string; value: string; onEdit: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityHint="Edit dining preferences" onPress={onEdit}
    style={({ pressed }) => [styles.detail, pressed && styles.pressed]}>
    <Ionicons name={icon} size={21} color={colors.textMuted} />
    <View style={styles.detailText}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, !value && styles.unset]}>{value || 'Add preference'}</Text>
    </View>
    <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card },
  container: { width: '100%', maxWidth: 560, paddingHorizontal: 20, paddingBottom: 28, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  title: { flex: 1, fontSize: 30, fontWeight: '700', letterSpacing: -1, color: colors.text },
  settings: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  emailIssue: { backgroundColor: colors.warningSoft, borderRadius: 12, padding: 14, marginTop: 12 },
  emailIssueText: { color: colors.text, fontWeight: '600', lineHeight: 20 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 22 },
  identityText: { flex: 1, gap: 5 },
  name: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6, color: colors.text },
  metadata: { fontSize: 14, lineHeight: 21, color: colors.textMuted },
  bio: { fontSize: 16, lineHeight: 23, color: colors.text, marginTop: 18 },
  stats: { marginTop: 16, columnGap: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 22, marginBottom: 30 },
  button: { flexGrow: 1, flexBasis: 132, minHeight: 46, paddingVertical: 10, paddingHorizontal: 8,
    borderRadius: 12, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  buttonLabel: { fontSize: 14, fontWeight: '600', color: colors.text, flexShrink: 1, textAlign: 'center' },
  edit: { backgroundColor: colors.primary },
  editLabel: { color: colors.card },
  sectionTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.45, color: colors.text, paddingBottom: 6 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 15, paddingVertical: 17,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  detailText: { flex: 1, gap: 4 },
  label: { fontSize: 13, color: colors.textMuted },
  value: { fontSize: 16, lineHeight: 22, fontWeight: '500', color: colors.text },
  unset: { color: colors.primary },
  pressed: { opacity: 0.6 },
});
