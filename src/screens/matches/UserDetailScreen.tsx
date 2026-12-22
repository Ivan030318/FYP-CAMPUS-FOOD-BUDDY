import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { canRetryInvite } from '../../services/matchService';
import { getBuddyRequest, sendBuddyRequest } from '../../services/requestService';
import { submitReport } from '../../services/reportService';
import { blockUser } from '../../services/userService';
import { BuddyProfileDetails } from '../../components/BuddyProfileDetails';
import { Tag } from '../../components/Tag';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { useConfirmAction } from '../../components/ConfirmAction';
import { colors } from '../../theme/colors';
import type { MainTabParamList, MatchesStackParamList } from '../../navigation/MainTabs';
import { formatMealTime, type FoodBuddyRequest } from '../../types';

type Props = NativeStackScreenProps<MatchesStackParamList, 'UserDetail'>;

export default function UserDetailScreen({ route, navigation }: Props) {
  const { candidate } = route.params;
  const { profile: candidateProfile, sharedFoodPreferences, sharedMealTimes, sameDiningLocation } =
    candidate;
  const { firebaseUser, refreshProfile } = useAuth();
  const [sending, setSending] = useState(false);
  const [existingRequest, setExistingRequest] = useState<FoodBuddyRequest | null>(null);
  const [loadingRequest, setLoadingRequest] = useState(true);
  const [requestLoadError, setRequestLoadError] = useState('');
  const [requestRetryKey, setRequestRetryKey] = useState(0);
  const [reportReason, setReportReason] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [showSafety, setShowSafety] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [blocking, setBlocking] = useState(false);
  const [blockError, setBlockError] = useState('');
  const [reportSent, setReportSent] = useState(false);
  const { confirm, dialog } = useConfirmAction();

  useEffect(() => {
    if (!firebaseUser) return;
    setRequestError('');
    setRequestLoadError('');
    setLoadingRequest(true);
    getBuddyRequest(firebaseUser.uid, candidateProfile.user_id)
      .then(request => setExistingRequest(request && canRetryInvite(request) ? null : request))
      .catch(() => setRequestLoadError('Could not check the request status. Please try again before sending a request.'))
      .finally(() => setLoadingRequest(false));
  }, [candidateProfile.user_id, firebaseUser, requestRetryKey]);

  const handleSendRequest = async () => {
    if (!firebaseUser) return;
    setRequestError('');
    setSending(true);
    try {
      const requestId = await sendBuddyRequest(firebaseUser.uid, candidateProfile.user_id);
      setExistingRequest({
        request_id: requestId,
        participant_ids: [firebaseUser.uid, candidateProfile.user_id].sort(),
        requester_id: firebaseUser.uid,
        recipient_id: candidateProfile.user_id,
        status: 'pending',
        created_at: Date.now(),
      });
    } catch (err: any) {
      setRequestError(err?.message ?? 'Could not send the request. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleReport = async () => {
    if (!firebaseUser) return;
    if (!reportReason.trim()) {
      setReportError('Enter a reason before submitting.');
      return;
    }
    setReportError('');
    setReportSubmitting(true);
    try {
      await submitReport(firebaseUser.uid, candidateProfile.user_id, reportReason.trim());
      setShowReport(false);
      setReportReason('');
      setReportSent(true);
    } catch (err: any) {
      setReportError(err?.message ?? 'Could not submit this report. Please try again.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleBlock = async () => {
    if (!firebaseUser) return;
    setBlockError('');
    setBlocking(true);
    try {
      await blockUser(firebaseUser.uid, candidateProfile.user_id);
      await refreshProfile();
      navigation.goBack();
    } catch (err: any) {
      setBlockError(
        err?.code === 'permission-denied'
          ? 'Blocking needs the latest Firestore Rules to be published in Firebase Console.'
          : err?.message ?? 'Could not block this user. Please try again.'
      );
    } finally {
      setBlocking(false);
    }
  };

  const confirmBlock = () => {
    confirm({ title: `Block ${candidateProfile.display_name}?`, message: 'You’ll no longer see them in Discover or be able to send each other requests.',
      confirmLabel: 'Block user', danger: true, onConfirm: () => { void handleBlock(); } });
  };

  return (
    <View style={styles.screen}>
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <BuddyProfileDetails profile={candidateProfile}>
        <View style={styles.sharedPanel}>
          <View style={styles.sharedHeading}><Text style={styles.sectionTitle}>In common</Text><Text style={styles.score}>{candidate.score}% match</Text></View>
          <View style={styles.tagRow}>
            {[...sharedMealTimes.map(formatMealTime), ...sharedFoodPreferences, ...(sameDiningLocation ? ['Same dining spot'] : [])].map(value => <Tag key={value} label={value} selected />)}
          </View>
        </View>
      </BuddyProfileDetails>

      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showSafety }} onPress={() => setShowSafety(value => !value)} style={styles.safetyToggle}>
        <Ionicons name="shield-outline" size={16} color={colors.textMuted} />
        <Text style={styles.safetyText}>Privacy and safety</Text>
        <Ionicons name={showSafety ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </Pressable>
      {reportSent ? <Notice message="Report submitted" /> : null}
      {showSafety ? <View>
        {showReport ? <View style={styles.reportBox}>
          <TextInput placeholder="Describe the issue…" placeholderTextColor={colors.textMuted} value={reportReason} onChangeText={setReportReason} style={styles.reportInput} multiline maxLength={1000} editable={!reportSubmitting} />
          <Text style={styles.counter}>{reportReason.length}/1000</Text>
          {reportError ? <Text style={styles.requestError}>{reportError}</Text> : null}
          <Button title="Submit report" variant="outline" onPress={handleReport} loading={reportSubmitting} style={styles.button} />
        </View> : !reportSent ? <Button title="Report user" variant="outline" onPress={() => setShowReport(true)} style={styles.button} /> : null}
        <Button title="Block user" variant="danger" onPress={confirmBlock} loading={blocking} style={styles.button} />
        {blockError ? <Text style={styles.requestError}>{blockError}</Text> : null}
      </View> : null}
    </ScrollView>

    <View style={styles.footer}><View style={styles.footerInner}>
      {candidate.previousChatId && existingRequest?.status === 'accepted' ? <Button title="Open chat"
        onPress={() => navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate('ChatsTab', {
          screen: 'ChatRoom', initial: false, params: { chatId: existingRequest.request_id,
            otherUserName: candidateProfile.display_name, otherUserId: candidateProfile.user_id },
        })} /> : existingRequest ? <Notice tone={existingRequest.status === 'rejected' ? 'info' : 'success'} message={existingRequest.status === 'accepted' ? 'Already connected'
        : existingRequest.status === 'rejected' ? 'Request declined'
          : existingRequest.requester_id === firebaseUser?.uid ? 'Request sent' : 'Request received'} /> : <Button
        title="Send buddy request"
        onPress={handleSendRequest}
        loading={sending || loadingRequest}
        disabled={loadingRequest || !!requestLoadError}
      />}
      {requestLoadError ? (
        <View style={styles.requestCheckError}>
          <Text style={styles.requestError}>{requestLoadError}</Text>
          <Button title="Try Again" variant="outline" onPress={() => setRequestRetryKey((key) => key + 1)} style={styles.retryButton} />
        </View>
      ) : null}
      {requestError ? <Text style={styles.requestError}>{requestError}</Text> : null}

    </View></View>
    {dialog}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card },
  container: { padding: 20, paddingBottom: 24, width: '100%', maxWidth: 680, alignSelf: 'center' },
  sharedPanel: { backgroundColor: colors.secondarySoft, borderRadius: 12, padding: 15, paddingBottom: 7, marginTop: 16, marginBottom: 10 },
  sharedHeading: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  score: { fontSize: 12, color: colors.success, fontWeight: '700' },
  footer: { backgroundColor: colors.card, borderTopWidth: 1, borderColor: colors.border },
  footerInner: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  safetyToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginTop: 8 },
  safetyText: { flex: 1, color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  requestError: { color: colors.danger, backgroundColor: '#FFF1F0', borderRadius: 10, padding: 10, fontSize: 13, marginTop: 10 },
  requestCheckError: { marginTop: 10 },
  retryButton: { marginTop: 8, minHeight: 42, paddingVertical: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 10 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap' },
  button: { marginTop: 12 },
  reportBox: { marginTop: 12 },
  counter: { color: colors.textMuted, fontSize: 10, textAlign: 'right', marginTop: 4 },
  reportInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    minHeight: 80,
    textAlignVertical: 'top',
    color: colors.text,
    backgroundColor: colors.card,
  },
});

