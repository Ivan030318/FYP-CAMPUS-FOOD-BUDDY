import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Pressable, ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../../components/Avatar';
import { Tag } from '../../components/Tag';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import type { ProfileStackParamList } from '../../navigation/MainTabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileHome'>;

export default function ProfileScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { profile, logout, emailVerified, sendVerificationEmail, refreshEmailVerification } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [verificationLoading, setVerificationLoading] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } catch (err: any) {
      Alert.alert('Could not log out', err?.message ?? 'Please try again.');
      setLoggingOut(false);
    }
  };

  const handleVerification = async () => {
    setVerificationLoading(true);
    try {
      await sendVerificationEmail();
      Alert.alert('Verification email sent', 'Open the email we sent, verify your address, then tap “I verified my email” here.');
    } catch (err: any) {
      Alert.alert('Could not send verification email', err?.message ?? 'Please try again shortly.');
    } finally {
      setVerificationLoading(false);
    }
  };

  const handleRefreshVerification = async () => {
    setVerificationLoading(true);
    try {
      await refreshEmailVerification();
    } catch (err: any) {
      Alert.alert('Could not refresh verification', err?.message ?? 'Please try again.');
    } finally {
      setVerificationLoading(false);
    }
  };

  if (!profile) return null;

  const completedFields = [
    profile.food_preferences.length > 0,
    profile.available_meal_times.length > 0,
    Boolean(profile.dining_location.trim()),
  ].filter(Boolean).length;
  const completion = Math.round((completedFields / 3) * 100);

  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top + 16 }]}>
      <View style={styles.topRow}><Text accessibilityRole="header" style={styles.pageTitle}>Profile</Text><Button title="Edit profile" variant="outline" onPress={() => navigation.navigate('EditProfile')} style={styles.editButton} /></View>
      <View style={styles.header}>
        <Avatar name={profile.display_name} uri={profile.profile_photo_url} size={68} />
        <View style={styles.identity}>
          <Text style={styles.name}>{profile.display_name}</Text>
          <Text style={styles.email}>{profile.university_email}</Text>
          {emailVerified ? <View style={styles.verifiedRow}><Ionicons name="shield-checkmark-outline" size={14} color={colors.success} /><Text style={styles.verifiedText}>University email verified</Text></View> : null}
        </View>
      </View>

      {!emailVerified ? (
        <View style={styles.verificationCard}>
          <Text style={styles.verificationTitle}>Verify your email</Text>
          <Text style={styles.verificationText}>We sent a confirmation link to your university email. Verification helps keep Campus Food Buddy safe.</Text>
          <Button title="Resend Verification Email" variant="outline" onPress={handleVerification} loading={verificationLoading} style={styles.verificationButton} />
          <Button title="I Verified My Email" onPress={handleRefreshVerification} loading={verificationLoading} style={styles.verificationButton} />
        </View>
      ) : null}

      {completion < 100 ? <View style={styles.completionCard}>
        <View style={styles.completionRow}>
          <View><Text style={styles.completionTitle}>Dining profile</Text><Text style={styles.completionText}>{completedFields}/3 details completed</Text></View>
          <Text style={styles.completionPercent}>{completion}%</Text>
        </View>
        <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${completion}%` }]} /></View>
        <Button title="Complete My Profile" variant="outline" onPress={() => navigation.navigate('EditProfile')} style={styles.completionButton} />
      </View> : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About you</Text>
        <Text style={styles.value}>{[profile.age ? `${profile.age} years old` : '', profile.gender, profile.course].filter(Boolean).join(' · ') || 'No details added yet'}</Text>
        {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
        <Text style={styles.publicNote}>Visible to signed-in users</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Dining preferences</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit preferred dining spot" onPress={() => navigation.navigate('EditProfile')} style={styles.locationCard}>
          <Ionicons name="location-outline" size={20} color={colors.primary} style={styles.locationIcon} />
          <Text style={[styles.value, styles.locationValue]}>{profile.dining_location || 'Add a dining spot'}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </Pressable>
        <Text style={styles.sectionHeading}>Food preferences</Text>
        <View style={styles.tagRow}>
          {profile.food_preferences.length ? (
            profile.food_preferences.map((p) => <Tag key={p} label={p} />)
          ) : (
            <Text style={styles.empty}>Not set yet</Text>
          )}
        </View>
        <Text style={styles.sectionHeading}>Available meal times</Text>
        <View style={styles.tagRow}>
          {profile.available_meal_times.length ? (
            profile.available_meal_times.map((t) => <Tag key={t} label={t} />)
          ) : (
            <Text style={styles.empty}>Not set yet</Text>
          )}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <AccountRow icon="calendar-outline" label="Buddy history" onPress={() => navigation.navigate('DiningHistory')} />
        <AccountRow icon="shield-outline" label="Blocked users" onPress={() => navigation.navigate('BlockedUsers')} />
        <AccountRow icon="log-out-outline" label="Log out" onPress={() => { void handleLogout(); }} pending={loggingOut} danger />
      </View>
    </ScrollView>
  );
}

function AccountRow({ icon, label, onPress, pending, danger }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; pending?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={pending} style={styles.accountRow}>
    <Ionicons name={icon} size={19} color={danger ? colors.danger : colors.textMuted} />
    <Text style={[styles.accountLabel, danger && styles.danger]}>{label}</Text>
    {pending ? <ActivityIndicator color={colors.danger} /> : !danger ? <Ionicons name="chevron-forward" size={15} color={colors.textMuted} /> : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 32, width: '100%', maxWidth: 680, alignSelf: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 22 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.6, color: colors.primary, marginBottom: 8 },
  pageTitle: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6, color: colors.text },
  editButton: { minHeight: 40, paddingVertical: 7, paddingHorizontal: 22 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, marginBottom: 8 },
  identity: { flex: 1, minWidth: 0 },
  name: { fontSize: 23, fontWeight: '800', color: colors.text },
  email: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 7 },
  verificationCard: { backgroundColor: '#FFF8E8', borderWidth: 1, borderColor: '#F3DDA5', borderRadius: 16, padding: 16, marginBottom: 12 },
  verificationTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  verificationText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  verificationButton: { marginTop: 10, paddingVertical: 10 },
  verifiedCard: { backgroundColor: colors.secondarySoft, borderRadius: 14, padding: 13, marginBottom: 12 },
  verifiedText: { color: colors.success, fontSize: 13, fontWeight: '700' },
  completionCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, marginBottom: 12 },
  completionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  completionTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  completionText: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  completionPercent: { color: colors.primary, fontSize: 21, fontWeight: '700' },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surface, marginTop: 14 },
  progressFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 4 },
  completionButton: { marginTop: 14, paddingVertical: 10 },
  completionReady: { color: colors.success, fontSize: 13, fontWeight: '600', marginTop: 14 },
  section: { borderTopWidth: 1, borderColor: colors.border, paddingVertical: 17 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 12 },
  sectionHeading: { fontSize: 13, fontWeight: '600', color: colors.textMuted, marginTop: 10, marginBottom: 8 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap' },
  locationCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 12, padding: 12 },
  locationIcon: { marginRight: 8 },
  locationValue: { flex: 1 },
  value: { fontSize: 14, fontWeight: '600', color: colors.text },
  bio: { fontSize: 14, lineHeight: 21, color: colors.text, marginTop: 10 },
  publicNote: { fontSize: 12, color: colors.textMuted, marginTop: 10 },
  empty: { fontSize: 13, color: colors.textMuted, fontStyle: 'italic' },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, borderBottomWidth: 1, borderColor: colors.border },
  accountLabel: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
  danger: { color: colors.danger },
});


