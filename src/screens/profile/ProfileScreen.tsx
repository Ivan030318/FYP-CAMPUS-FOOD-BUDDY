import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import type { ProfileStackParamList } from '../../navigation/MainTabs';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileHome'>;
type Icon = React.ComponentProps<typeof Ionicons>['name'];

export default function ProfileScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { profile, logout, emailVerified, sendVerificationEmail, refreshEmailVerification } = useAuth();
  const [showVerification, setShowVerification] = useState(false);
  const [verificationAction, setVerificationAction] = useState<'send' | 'check' | null>(null);
  const [verificationMessage, setVerificationMessage] = useState<{ text: string; failed?: boolean } | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const handleLogout = async () => {
    setLogoutError('');
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      setLogoutError('Could not log out. Please try again.');
    } finally {
      setLoggingOut(false);
    }
  };

  const verify = async (action: 'send' | 'check') => {
    setVerificationAction(action);
    setVerificationMessage(null);
    try {
      if (action === 'send') {
        await sendVerificationEmail();
        setVerificationMessage({ text: 'Link sent. Check your inbox and spam folder.' });
      } else {
        await refreshEmailVerification();
        setVerificationMessage({ text: 'If it still says unverified, open the link in your email first.' });
      }
    } catch {
      setVerificationMessage({ text: action === 'send' ? 'Could not send the link. Try again shortly.' : 'Could not check verification. Try again.', failed: true });
    } finally {
      setVerificationAction(null);
    }
  };

  if (!profile) return null;

  const about = [profile.age ? `${profile.age} years old` : '', profile.gender?.trim(), profile.course?.trim()].filter(Boolean).join(' · ');
  const mealTimes = profile.available_meal_times.map(time => time === 'Tea Break / Afternoon Snack' ? 'Tea break' : time).join(', ');
  const foods = profile.food_preferences.map(food => food === 'No Specific Preference' ? 'No preference' : food).join(', ');
  const diningSpot = profile.dining_location.trim();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.container, { paddingTop: insets.top + 18 }]}>
      <View style={styles.topRow}>
        <Text accessibilityRole="header" style={styles.pageTitle}>Profile</Text>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('EditProfile')} style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
          <Ionicons name="pencil-outline" size={16} color={colors.primary} />
          <Text style={styles.editLabel}>Edit profile</Text>
        </Pressable>
      </View>

      <View style={styles.identity}>
        <View style={styles.identityRow}>
          <Avatar name={profile.display_name} uri={profile.profile_photo_url} size={62} />
          <View style={styles.identityText}>
            <Text style={styles.name}>{profile.display_name}</Text>
            {about ? <Text style={styles.metadata}>{about}</Text> : null}
          </View>
        </View>
        {profile.bio?.trim() ? <Text style={styles.bio}>{profile.bio.trim()}</Text> : null}
      </View>

      <View style={[styles.sections, wide && styles.sectionsWide]}>
        <View style={[styles.section, wide && styles.sectionWide]}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Dining preferences</Text>
          <Detail icon="time-outline" label="Meal times" value={mealTimes || 'Not set'} />
          <Detail icon="restaurant-outline" label="Food preferences" value={foods || 'Not set'} />
          {diningSpot ? <Detail icon="location-outline" label="Usual dining spot" value={diningSpot} /> : null}
        </View>

        <View style={[styles.section, wide && styles.sectionWide]}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Account</Text>
          <Detail icon="mail-outline" label="University email" value={profile.university_email}
            accessory={emailVerified
              ? <View accessibilityLabel="University email verified" style={styles.verified}><Ionicons name="checkmark-circle" size={15} color={colors.success} /><Text style={styles.verifiedLabel}>Verified</Text></View>
              : <Pressable accessibilityRole="button" accessibilityState={{ expanded: showVerification }} onPress={() => setShowVerification(value => !value)} style={styles.verifyButton}>
                <Text style={styles.link}>{showVerification ? 'Hide' : 'Verify'}</Text>
              </Pressable>} />
          {!emailVerified && showVerification ? <View style={styles.verification}>
            <Text style={styles.verificationHint}>Verify using the link sent to your university email.</Text>
            <View style={styles.verificationActions}>
              <VerifyAction title="Send link" pending={verificationAction === 'send'} disabled={!!verificationAction} onPress={() => { void verify('send'); }} />
              <VerifyAction title="I verified my email" pending={verificationAction === 'check'} disabled={!!verificationAction} onPress={() => { void verify('check'); }} />
            </View>
            {verificationMessage ? <Text accessibilityRole="alert" style={[styles.feedback, verificationMessage.failed && styles.danger]}>{verificationMessage.text}</Text> : null}
          </View> : null}
          <AccountLink icon="calendar-outline" label="Buddy history" onPress={() => navigation.navigate('DiningHistory')} />
          <AccountLink icon="shield-outline" label="Blocked users" onPress={() => navigation.navigate('BlockedUsers')} />
          <AccountLink icon="log-out-outline" label="Log out" onPress={() => { void handleLogout(); }} pending={loggingOut} danger />
          {logoutError ? <Text accessibilityRole="alert" style={[styles.feedback, styles.danger]}>{logoutError}</Text> : null}
        </View>
      </View>
    </ScrollView>
  );
}

function Detail({ icon, label, value, accessory }: { icon: Icon; label: string; value: string; accessory?: React.ReactNode }) {
  return <View style={styles.detail}>
    <View style={styles.iconCell}><Ionicons name={icon} size={17} color={colors.textMuted} /></View>
    <View style={styles.detailText}><Text style={styles.label}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>
    {accessory}
  </View>;
}

function AccountLink({ icon, label, onPress, pending, danger }: { icon: Icon; label: string; onPress: () => void; pending?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ busy: !!pending, disabled: !!pending }} onPress={onPress} disabled={pending}
    style={({ pressed }) => [styles.accountRow, pressed && styles.pressed]}>
    <View style={styles.iconCell}><Ionicons name={icon} size={17} color={danger ? colors.danger : colors.textMuted} /></View>
    <Text style={[styles.accountLabel, danger && styles.danger]}>{label}</Text>
    {pending ? <ActivityIndicator size="small" color={colors.danger} /> : !danger ? <Ionicons name="chevron-forward" size={16} color={colors.textMuted} /> : null}
  </Pressable>;
}

function VerifyAction({ title, pending, disabled, onPress }: { title: string; pending: boolean; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ busy: pending, disabled }} onPress={onPress} disabled={disabled} style={styles.verifyAction}>
    {pending ? <ActivityIndicator size="small" color={colors.primary} /> : <Text style={styles.link}>{title}</Text>}
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { width: '100%', maxWidth: 960, paddingHorizontal: 18, paddingBottom: 28, alignSelf: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 18 },
  pageTitle: { flex: 1, fontSize: 30, fontWeight: '800', letterSpacing: -0.7, color: colors.text },
  edit: { minHeight: 44, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, backgroundColor: colors.primarySoft },
  editLabel: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  identity: { borderBottomWidth: 1, borderColor: colors.border, paddingBottom: 19, marginBottom: 17 },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identityText: { flex: 1, minWidth: 0 },
  name: { fontSize: 23, fontWeight: '800', letterSpacing: -0.45, color: colors.text },
  metadata: { fontSize: 13, lineHeight: 20, color: colors.textMuted, marginTop: 3 },
  bio: { fontSize: 14, lineHeight: 21, color: colors.text, marginTop: 11 },
  sections: { gap: 14 },
  sectionsWide: { flexDirection: 'row', alignItems: 'flex-start' },
  section: { minWidth: 0, backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border },
  sectionWide: { flex: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text, paddingTop: 13, paddingBottom: 8 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 9, borderTopWidth: 1, borderColor: colors.border },
  iconCell: { width: 27, alignItems: 'center', justifyContent: 'center' },
  detailText: { flex: 1, minWidth: 0 },
  label: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  detailValue: { fontSize: 14, lineHeight: 19, color: colors.text, marginTop: 2 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedLabel: { fontSize: 11, fontWeight: '700', color: colors.success },
  verifyButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 5 },
  link: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  verification: { paddingBottom: 8, paddingLeft: 36 },
  verificationHint: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  verificationActions: { marginTop: 5, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  verifyAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 7 },
  feedback: { fontSize: 12, lineHeight: 17, color: colors.textMuted, paddingVertical: 6 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 46, paddingVertical: 5, borderTopWidth: 1, borderColor: colors.border },
  accountLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  danger: { color: colors.danger },
  pressed: { opacity: 0.65 },
});


