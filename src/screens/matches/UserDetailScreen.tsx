import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, TextInput, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { getBuddyRequest, sendBuddyRequest } from '../../services/requestService';
import { submitReport } from '../../services/reportService';
import { blockUser } from '../../services/userService';
import { Avatar } from '../../components/Avatar';
import { Tag } from '../../components/Tag';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import type { MatchesStackParamList } from '../../navigation/MainTabs';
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

  useEffect(() => {
    if (!firebaseUser) return;
    setRequestError('');
    setRequestLoadError('');
    setLoadingRequest(true);
    getBuddyRequest(firebaseUser.uid, candidateProfile.user_id)
      .then(setExistingRequest)
      .catch(() => setRequestLoadError('Could not check the request status. Please try again before sending a request.'))
      .finally(() => setLoadingRequest(false));
  }, [candidateProfile.user_id, firebaseUser, requestRetryKey]);

  const handleSendRequest = async () => {
    if (!firebaseUser) return;
    setSending(true);
    try {
      await sendBuddyRequest(firebaseUser.uid, candidateProfile.user_id);
      setExistingRequest({
        request_id: '',
        participant_ids: [firebaseUser.uid, candidateProfile.user_id].sort(),
        requester_id: firebaseUser.uid,
        recipient_id: candidateProfile.user_id,
        status: 'pending',
        created_at: Date.now(),
      });
      Alert.alert('Request sent!', `Check Updates when ${candidateProfile.display_name} responds.`);
      navigation.goBack();
    } catch (err: any) {
      setRequestError(err?.message ?? 'Could not send the request. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleReport = async () => {
    if (!firebaseUser) return;
    if (!reportReason.trim()) {
      Alert.alert('Reason required', 'Please describe why you are reporting this user.');
      return;
    }
    setReportError('');
    setReportSubmitting(true);
    try {
      await submitReport(firebaseUser.uid, candidateProfile.user_id, reportReason.trim());
      setShowReport(false);
      setReportReason('');
      Alert.alert('Report submitted', 'Thank you, our admin team will review this report.');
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
    Alert.alert(
      `Block ${candidateProfile.display_name}?`,
      'They will be hidden from Matches and neither of you can send a new buddy request.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block User', style: 'destructive', onPress: () => { void handleBlock(); } },
      ]
    );
  };

  return (
    <View style={styles.screen}>
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Avatar name={candidateProfile.display_name} uri={candidateProfile.profile_photo_url} size={76} />
        <View style={styles.identity}>
          <Text accessibilityRole="header" style={styles.name}>{candidateProfile.display_name}{candidateProfile.age ? `, ${candidateProfile.age}` : ''}</Text>
          {[candidateProfile.course, candidateProfile.gender].filter(Boolean).length ? <Text style={styles.headerMeta}>{[candidateProfile.course, candidateProfile.gender].filter(Boolean).join(' · ')}</Text> : null}
        </View>
      </View>

      {candidateProfile.bio ? <Text style={styles.bio}>{candidateProfile.bio}</Text> : null}

      <View style={styles.sharedPanel}>
        <View style={styles.sharedHeading}><Text style={styles.sectionTitle}>In common</Text><Text style={styles.score}>{candidate.score}% match</Text></View>
        <View style={styles.tagRow}>
          {[...sharedMealTimes.map(formatMealTime), ...sharedFoodPreferences, ...(sameDiningLocation ? ['Same dining spot'] : [])].map(value => <Tag key={value} label={value} selected />)}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Food preferences</Text>
        <View style={styles.tagRow}>
          {candidateProfile.food_preferences.length ? candidateProfile.food_preferences.map(p => <Tag key={p} label={p} />) : <Text style={styles.value}>Not set</Text>}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Available meal times</Text>
        <View style={styles.tagRow}>
          {candidateProfile.available_meal_times.length ? candidateProfile.available_meal_times.map(t => <Tag key={t} label={formatMealTime(t)} />) : <Text style={styles.value}>Not set</Text>}
        </View>
      </View>

      {candidateProfile.dining_location.trim() ? <View style={styles.section}>
        <Text style={styles.sectionTitle}>Usual dining spot</Text>
        <Text style={styles.value}>
          {candidateProfile.dining_location}
        </Text>
      </View> : null}

      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showSafety }} onPress={() => setShowSafety(value => !value)} style={styles.safetyToggle}>
        <Ionicons name="shield-outline" size={16} color={colors.textMuted} />
        <Text style={styles.safetyText}>Privacy and safety</Text>
        <Ionicons name={showSafety ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </Pressable>
      {showSafety ? <View>
        {showReport ? <View style={styles.reportBox}>
          <TextInput placeholder="Describe the issue…" placeholderTextColor={colors.textMuted} value={reportReason} onChangeText={setReportReason} style={styles.reportInput} multiline maxLength={1000} editable={!reportSubmitting} />
          <Text style={styles.counter}>{reportReason.length}/1000</Text>
          {reportError ? <Text style={styles.requestError}>{reportError}</Text> : null}
          <Button title="Submit report" variant="outline" onPress={handleReport} loading={reportSubmitting} style={styles.button} />
        </View> : <Button title="Report user" variant="outline" onPress={() => setShowReport(true)} style={styles.button} />}
        <Button title="Block user" variant="danger" onPress={confirmBlock} loading={blocking} style={styles.button} />
        {blockError ? <Text style={styles.requestError}>{blockError}</Text> : null}
      </View> : null}
    </ScrollView>

    <View style={styles.footer}><View style={styles.footerInner}>
      <Button
        title={
          existingRequest?.status === 'accepted'
            ? 'Already Connected'
            : existingRequest?.status === 'rejected'
              ? 'Request Declined'
              : existingRequest?.status === 'pending'
                ? existingRequest.requester_id === firebaseUser?.uid
                  ? 'Request Sent'
                  : 'Request Received'
                : 'Send buddy request'
        }
        onPress={handleSendRequest}
        loading={sending || loadingRequest}
        disabled={!!existingRequest || loadingRequest || !!requestLoadError}
      />
      {requestLoadError ? (
        <View style={styles.requestCheckError}>
          <Text style={styles.requestError}>{requestLoadError}</Text>
          <Button title="Try Again" variant="outline" onPress={() => setRequestRetryKey((key) => key + 1)} style={styles.retryButton} />
        </View>
      ) : null}
      {requestError ? <Text style={styles.requestError}>{requestError}</Text> : null}

    </View></View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card },
  container: { padding: 20, paddingBottom: 24, width: '100%', maxWidth: 680, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 15, paddingVertical: 12 },
  identity: { flex: 1 },
  name: { fontSize: 27, fontWeight: '800', letterSpacing: -0.7, color: colors.text },
  headerMeta: { fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 4 },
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
  explanationBox: { backgroundColor: colors.primarySoft, borderRadius: 14, padding: 14, marginBottom: 14 },
  explanationTitle: { color: colors.primary, fontSize: 13, fontWeight: '700', marginBottom: 7 },
  explanationText: { color: colors.text, fontSize: 13, lineHeight: 20 },
  section: { paddingHorizontal: 4, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 4 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 10 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap' },
  value: { fontSize: 15, color: colors.text },
  bio: { fontSize: 14, lineHeight: 21, color: colors.text, marginTop: 8 },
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

