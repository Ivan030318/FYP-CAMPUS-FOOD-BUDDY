import React, { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../../components/Button';
import { ScreenHeading } from '../../components/ScreenHeading';
import { useAuth } from '../../context/AuthContext';
import type { ProfileStackParamList } from '../../navigation/MainTabs';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<ProfileStackParamList, 'Settings'>;
type Panel = 'alerts' | 'verify' | 'reset' | 'logout';
type Action = 'alerts' | 'settings' | 'send-verification' | 'check-verification' | 'reset' | 'logout';
type Icon = React.ComponentProps<typeof Ionicons>['name'];

export default function SettingsScreen({ navigation }: Props) {
  const { firebaseUser, phoneAlerts, emailVerified, verificationFailed, sendVerificationEmail, refreshEmailVerification, resetPassword, logout } = useAuth();
  const email = firebaseUser?.email?.trim();
  const alerts = phoneAlerts.status;
  const alertLabel = {
    on: 'On', off: 'Off', blocked: 'Blocked', pending: 'Pending',
    error: 'Retry', loading: 'Checking', unavailable: 'In app',
  }[alerts];
  const [open, setOpen] = useState<Panel | null>(verificationFailed && !emailVerified ? 'verify' : null);
  const guard = useRef(false);
  const [busy, setBusy] = useState<Action | null>(null);
  const [notice, setNotice] = useState<{ message: string; error?: boolean } | null>(null);

  function toggle(panel: Panel) {
    if (guard.current) return;
    setOpen(current => current === panel ? null : panel);
    setNotice(null);
  }

  async function run(action: Action, work: () => Promise<string | void>, failure: string) {
    if (guard.current) return;
    guard.current = true;
    setBusy(action);
    setNotice(null);
    try {
      const message = await work();
      if (message) setNotice({ message });
    } catch {
      setNotice({ message: failure, error: true });
    } finally {
      guard.current = false;
      setBusy(null);
    }
  }

  const feedback = notice ? <Text accessibilityRole={notice.error ? 'alert' : 'text'} accessibilityLiveRegion="polite"
    style={[styles.notice, notice.error && styles.error]}>{notice.message}</Text> : null;

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <ScreenHeading title="Settings" icon="settings-outline" />

    <Text accessibilityRole="header" style={styles.heading}>Account</Text>
    <View style={styles.group}>
      <SettingsRow icon="mail-outline" title="Email verification" subtitle={email || 'No email address on this account'}
        status={emailVerified ? 'Verified' : 'Not verified'} verified={emailVerified} expanded={open === 'verify'}
        onPress={() => toggle('verify')} disabled={!!busy} />
      {open === 'verify' ? <View style={styles.details}>
        {emailVerified
          ? !notice && <Text style={styles.hint}>Your email address is verified.</Text>
          : email ? <>
            <Text style={styles.hint}>{verificationFailed ? 'Your verification email could not be sent. Try sending it again.' : 'Open the link in your email, then come back to check your status.'}</Text>
            <View style={styles.actions}>
              <Button title="Send verification email" loading={busy === 'send-verification'} disabled={!!busy}
                onPress={() => { void run('send-verification', async () => {
                  await sendVerificationEmail();
                  return 'Verification email sent. Check your inbox and spam folder.';
                }, 'Could not send the verification email. Please try again.'); }} />
              <Button title="Check verification" variant="outline" loading={busy === 'check-verification'} disabled={!!busy}
                onPress={() => { void run('check-verification', async () => await refreshEmailVerification()
                  ? 'Your email is verified.' : 'Still unverified. Open the link in your email first.',
                'Could not check verification. Please try again.'); }} />
            </View>
          </> : <Text style={styles.hint}>You need an email address on this account to verify it.</Text>}
        {feedback}
      </View> : null}
      <View style={styles.divider} />
      <SettingsRow icon="key-outline" title="Reset password" expanded={open === 'reset'} onPress={() => toggle('reset')} disabled={!!busy} />
      {open === 'reset' ? <View style={styles.details}>
        <Text style={styles.hint}>{email ? `Send a reset link to ${email}.` : 'This account has no email address for a reset link.'}</Text>
        {feedback}
        {email ? <View style={styles.actions}>
          <Button title="Send reset link" disabled={!!busy} loading={busy === 'reset'} onPress={() => {
            void run('reset', async () => {
              await resetPassword(email);
              return 'Password reset email sent. Check your inbox and spam folder.';
            }, 'Could not send a reset link. Please try again.');
          }} />
        </View> : null}
      </View> : null}
    </View>

    <Text accessibilityRole="header" style={styles.heading}>Notifications</Text>
    <View style={styles.group}>
      {alerts === 'unavailable' ? <View style={styles.row}>
        <View style={styles.rowIcon}>
          <Ionicons name="notifications-outline" size={18} color={colors.primaryDark} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>Invites and messages</Text>
          <Text style={styles.hint}>Check Updates in the app. This version doesn’t support phone alerts.</Text>
        </View>
      </View> : <>
        <SettingsRow icon="notifications-outline" title="Phone alerts" subtitle="Meal invitations and new messages"
          status={alertLabel} verified={alerts === 'on'} expanded={open === 'alerts'}
          onPress={() => toggle('alerts')} disabled={!!busy || alerts === 'loading'} />
        {open === 'alerts' ? <View style={styles.details}>
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {alerts === 'pending' ? 'Reconnect to finish turning alerts off. You may still receive alerts until then.'
              : alerts === 'error' ? 'Could not sync alerts. Check your connection and try again.'
              : alerts === 'blocked' ? 'Allow notifications in your phone settings, then come back to turn alerts on.'
              : 'Only on this phone. Alerts hide names and message text. Updates stay available in the app.'}
          </Text>
          {feedback}
          <View style={styles.actions}>
            {alerts === 'blocked' ? <Button title="Open phone settings" variant="outline"
              loading={busy === 'settings'} disabled={!!busy} onPress={() => {
                void run('settings', () => Linking.openSettings(), 'Open Settings on your phone to allow notifications.');
              }} /> : null}
            <Button title={alerts === 'on' ? 'Turn off alerts' : alerts === 'pending' || alerts === 'error' ? 'Retry' : 'Turn on alerts'}
              loading={busy === 'alerts'} disabled={!!busy} variant={alerts === 'on' ? 'outline' : 'primary'}
              onPress={() => {
                const action = alerts === 'on' || alerts === 'pending' ? 'disable' : alerts === 'error' ? 'refresh' : 'enable';
                void run('alerts', () => phoneAlerts.change(action), 'Could not change phone alerts.');
              }} />
          </View>
        </View> : null}
      </>}
    </View>

    <Text accessibilityRole="header" style={styles.heading}>Privacy</Text>
    <View style={styles.group}>
      <SettingsRow icon="shield-outline" title="Blocked users" disabled={!!busy} onPress={() => navigation.navigate('BlockedUsers')} />
    </View>

    <View style={[styles.group, styles.session]}>
      <SettingsRow icon="log-out-outline" title="Log out" danger expanded={open === 'logout'} onPress={() => toggle('logout')} disabled={!!busy} />
      {open === 'logout' ? <View style={styles.details}>
        <Text style={styles.hint}>Log out of Campus Food Buddy on this device?</Text>
        {feedback}
        <View style={styles.actions}>
          <Button title="Confirm logout" variant="danger" loading={busy === 'logout'} disabled={!!busy}
            onPress={() => { void run('logout', logout, 'Could not log out. Please try again.'); }} />
          <Button title="Cancel" variant="outline" onPress={() => toggle('logout')} disabled={!!busy} />
        </View>
      </View> : null}
    </View>
  </ScrollView>;
}

function SettingsRow({ icon, title, subtitle, status, verified, expanded, onPress, disabled, danger }: {
  icon: Icon; title: string; subtitle?: string; status?: string; verified?: boolean;
  expanded?: boolean; onPress: () => void; disabled: boolean; danger?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={status ? `${title}, ${status}` : title}
    accessibilityState={{ disabled, expanded }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <View style={[styles.rowIcon, danger && styles.dangerIcon]}>
      <Ionicons name={icon} size={18} color={danger ? colors.danger : colors.primaryDark} />
    </View>
    <View style={styles.rowText}>
      <Text style={[styles.rowTitle, danger && styles.dangerText]}>{title}</Text>
      {subtitle ? <Text style={styles.hint}>{subtitle}</Text> : null}
    </View>
    {status ? <Text style={[styles.status, verified ? styles.verified : styles.unverified]}>{status}</Text> : null}
    <Ionicons name={expanded === undefined ? 'chevron-forward' : expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 18, paddingBottom: 28 },
  heading: { color: colors.text, fontSize: 15, fontWeight: '800', marginTop: 16, marginBottom: 8, marginLeft: 2 },
  group: { borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.card },
  row: { minHeight: 60, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowIcon: { width: 34, height: 34, flexShrink: 0, backgroundColor: colors.primarySoft, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 3 },
  status: { fontSize: 11, fontWeight: '800', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 6, textAlign: 'center', maxWidth: '28%' },
  verified: { color: colors.success, backgroundColor: colors.secondarySoft },
  unverified: { color: colors.warning, backgroundColor: colors.warningSoft },
  divider: { marginHorizontal: 12, borderTopWidth: 1, borderColor: colors.border },
  details: { paddingHorizontal: 13, paddingBottom: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  notice: { fontSize: 13, lineHeight: 18, padding: 9, borderRadius: 8, marginTop: 8, color: colors.primaryDark, backgroundColor: colors.primarySoft },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft },
  session: { marginTop: 18 },
  dangerIcon: { backgroundColor: colors.dangerSoft },
  dangerText: { color: colors.danger },
  pressed: { opacity: 0.64 },
});
