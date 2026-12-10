import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { markChatRead, subscribeToMessages, sendMessage } from '../../services/chatService';
import { submitReport } from '../../services/reportService';
import { blockUser } from '../../services/userService';
import { LoadError } from '../../components/LoadError';
import { colors } from '../../theme/colors';
import type { Message } from '../../types';
import type { ChatsStackParamList } from '../../navigation/MainTabs';
import { LiveArrival } from '../../components/LiveArrival';
import { Avatar } from '../../components/Avatar';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

type Props = NativeStackScreenProps<ChatsStackParamList, 'ChatRoom'>;

function sameDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

function conversationDay(timestamp: number): string {
  const now = new Date();
  if (sameDay(timestamp, now.getTime())) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (sameDay(timestamp, yesterday.getTime())) return 'Yesterday';
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

function sameMessageGroup(a?: Message, b?: Message): boolean {
  return !!a && !!b && a.sender_id === b.sender_id && sameDay(a.sent_at, b.sent_at) && b.sent_at - a.sent_at < 5 * 60_000;
}

export default function ChatRoomScreen({ route, navigation }: Props) {
  const { chatId, otherUserId, otherUserName } = route.params;
  const isFocused = useIsFocused();
  const { firebaseUser, profile, refreshProfile } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesReady, setMessagesReady] = useState(false);
  const [draft, setDraft] = useState('');
  const [composerFocused, setComposerFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [showSafety, setShowSafety] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [safetyError, setSafetyError] = useState('');
  const listRef = useRef<FlatList<Message>>(null);
  const composerRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const isBlocked = profile?.blocked_users.includes(otherUserId) ?? false;
  const canSend = !!draft.trim() && !sending && !isBlocked;
  const greeting = `Hi ${otherUserName.trim().split(/\s+/)[0] || 'there'}!`;

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => <Pressable onPress={() => setShowSafety(visible => !visible)} accessibilityRole="button" accessibilityLabel="Chat safety options" style={styles.menuButton}>
        <Ionicons name="ellipsis-horizontal" size={23} color={colors.primaryDark} />
      </Pressable>,
    });
  }, [navigation]);

  useEffect(() => {
    setLoadError('');
    setMessagesReady(false);
    const unsubscribe = subscribeToMessages(chatId, (nextMessages) => {
      setMessages(nextMessages);
      setMessagesReady(true);
      if (firebaseUser) markChatRead(chatId, firebaseUser.uid).catch(() => undefined);
    }, () => {
      setLoadError('Could not load messages. Check your connection and try again.');
    });
    return unsubscribe;
  }, [chatId, firebaseUser, retryKey]);

  if (loadError) {
    return <LoadError title="Could not load messages" message={loadError} onRetry={() => setRetryKey((key) => key + 1)} />;
  }

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || !firebaseUser || isBlocked) return;
    setSendError('');
    setSending(true);
    try {
      await sendMessage(chatId, firebaseUser.uid, text);
      setDraft('');
    } catch (error: any) {
      setSendError(error?.message === 'Messages cannot be empty.' ? error.message : 'Message failed to send. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleReport = async () => {
    if (!firebaseUser) return;
    if (!reportReason.trim()) {
      setSafetyError('Please describe the issue before submitting a report.');
      return;
    }
    setSafetyError('');
    setReporting(true);
    try {
      await submitReport(firebaseUser.uid, otherUserId, reportReason.trim());
      setReportReason('');
      setShowSafety(false);
      Alert.alert('Report submitted', 'Thank you. An administrator will review this report.');
    } catch (error: any) {
      setSafetyError(error?.code === 'permission-denied' ? 'Could not submit. Confirm the latest Firestore Rules are published.' : error?.message ?? 'Could not submit this report.');
    } finally {
      setReporting(false);
    }
  };

  const confirmBlock = () => {
    Alert.alert(`Block ${otherUserName}?`, 'They will be hidden from Matches and you will no longer be able to message them from this chat.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block User', style: 'destructive', onPress: () => { void handleBlock(); } },
    ]);
  };

  const handleBlock = async () => {
    if (!firebaseUser) return;
    setSafetyError('');
    setBlocking(true);
    try {
      await blockUser(firebaseUser.uid, otherUserId);
      await refreshProfile();
      setShowSafety(false);
      navigation.goBack();
    } catch (error: any) {
      setSafetyError(error?.code === 'permission-denied' ? 'Could not block. Confirm the latest Firestore Rules are published.' : error?.message ?? 'Could not block this user.');
    } finally {
      setBlocking(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      {firebaseUser && otherUserId && !isBlocked && isFocused ? <LiveArrival key={chatId} chatId={chatId} uid={firebaseUser.uid} otherUid={otherUserId} otherName={otherUserName} /> : null}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.message_id}
        contentContainerStyle={styles.list}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={messagesReady ? <View style={styles.empty}>
          {!isBlocked ? <>
            <View style={styles.emptyAvatar}><Avatar name={otherUserName} size={47} /></View>
            <Text style={styles.emptyTitle}>Say hi to {otherUserName}</Text>
            {!draft.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="Add a greeting to the message"
              onPress={() => { setDraft(greeting); composerRef.current?.focus(); }}
              style={({ pressed }) => [styles.greeting, pressed && styles.greetingPressed]}>
              <Ionicons name="chatbubble-outline" size={15} color={colors.primaryDark} />
              <Text style={styles.greetingText}>{greeting}</Text>
            </Pressable> : null}
          </> : <Text style={styles.emptyTitle}>No messages yet</Text>}
        </View> : <ActivityIndicator accessibilityLabel="Loading messages" color={colors.primary} style={styles.empty} />}
        renderItem={({ item, index }) => {
          const mine = item.sender_id === firebaseUser?.uid;
          const previous = messages[index - 1];
          const dayBreak = !previous || !sameDay(previous.sent_at, item.sent_at);
          const joinsNext = sameMessageGroup(item, messages[index + 1]);
          return (
            <View>
              {dayBreak ? <View style={styles.day}>
                <View style={styles.dayLine} /><Text style={styles.dayText}>{conversationDay(item.sent_at)}</Text><View style={styles.dayLine} />
              </View> : null}
              <View style={[styles.bubbleRow, mine && styles.bubbleRowMine, joinsNext && styles.bubbleRowClose]}>
                <View style={styles.message}>
                  <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs,
                    joinsNext && (mine ? styles.joinMine : styles.joinTheirs)]}>
                    <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{item.text_content}</Text>
                  </View>
                  {!joinsNext ? <Text style={[styles.time, mine && styles.timeMine]}>
                    {new Date(item.sent_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </Text> : null}
                </View>
              </View>
            </View>
          );
        }}
      />
      {showSafety ? <View style={styles.safetyPanel}>
        <View style={styles.safetyHeader}><View><Text style={styles.safetyTitle}>Chat safety</Text><Text style={styles.safetyText}>Report or block {otherUserName}.</Text></View><Pressable onPress={() => setShowSafety(false)}><Text style={styles.closeSafety}>Close</Text></Pressable></View>
        <TextInput value={reportReason} onChangeText={setReportReason} placeholder="Why are you reporting this user?" placeholderTextColor={colors.textMuted} style={styles.reportInput} multiline maxLength={1000} editable={!reporting && !blocking} />
        {safetyError ? <Text style={styles.safetyError}>{safetyError}</Text> : null}
        <View style={styles.safetyActions}><Pressable onPress={handleReport} disabled={reporting || blocking} style={styles.reportButton}><Text style={styles.reportButtonText}>{reporting ? 'Sending…' : 'Report'}</Text></Pressable><Pressable onPress={confirmBlock} disabled={reporting || blocking} style={styles.blockButton}><Text style={styles.blockButtonText}>{blocking ? 'Blocking…' : 'Block'}</Text></Pressable></View>
      </View> : null}
      {isBlocked ? <View style={styles.blockedNotice}><Text style={styles.blockedText}>You blocked {otherUserName}. You can no longer send messages in this chat.</Text></View> : null}
      {sendError ? <Text style={styles.errorText}>{sendError}</Text> : null}
      <View style={styles.composer}>
        <View style={[styles.inputRow, composerFocused && styles.inputFocused]}>
          <TextInput
            ref={composerRef}
            accessibilityLabel="Message"
            value={draft}
            onChangeText={setDraft}
            onFocus={() => setComposerFocused(true)}
            onBlur={() => setComposerFocused(false)}
            placeholder="Message…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            multiline
            numberOfLines={Platform.OS === 'web' ? Math.min(4, draft.split('\n').length) : undefined}
            maxLength={1000}
            editable={!sending && !isBlocked}
          />
          <Pressable onPress={handleSend} accessibilityRole="button" accessibilityLabel={sending ? 'Sending message' : 'Send message'}
            accessibilityState={{ disabled: !canSend, busy: sending }} disabled={!canSend} style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}>
            {sending ? <ActivityIndicator size="small" color={colors.primaryDark} /> : <Ionicons name="arrow-up" size={20} color={canSend ? colors.card : colors.textMuted} />}
          </Pressable>
        </View>
        {draft.length >= 800 ? <Text style={styles.counter}>{draft.length}/1000</Text> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.card, width: '100%', maxWidth: 860, alignSelf: 'center' },
  list: { paddingHorizontal: 16, paddingVertical: 12, flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, gap: 8 },
  emptyAvatar: { padding: 4, borderRadius: 32, borderWidth: 1, borderColor: colors.border, marginTop: 4 },
  emptyTitle: { fontSize: 17, letterSpacing: -0.25, fontWeight: '800', color: colors.text, textAlign: 'center' },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, minHeight: 44, borderRadius: 13, backgroundColor: colors.primarySoft },
  greetingPressed: { opacity: 0.7 },
  greetingText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  day: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginVertical: 10 },
  dayLine: { width: 28, borderTopWidth: 1, borderColor: colors.border },
  dayText: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  bubbleRow: { flexDirection: 'row', marginBottom: 11 },
  bubbleRowClose: { marginBottom: 3 },
  bubbleRowMine: { justifyContent: 'flex-end' },
  message: { maxWidth: '80%', minWidth: 0 },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bubbleTheirs: {
    backgroundColor: colors.surface,
  },
  bubbleMine: {
    backgroundColor: colors.primary,
  },
  joinMine: { borderBottomRightRadius: 5 },
  joinTheirs: { borderBottomLeftRadius: 5 },
  bubbleText: { fontSize: 15, lineHeight: 21, color: colors.text },
  bubbleTextMine: { color: colors.card },
  time: { color: colors.textMuted, fontSize: 10, marginTop: 4, marginHorizontal: 3, alignSelf: 'flex-start' },
  timeMine: { alignSelf: 'flex-end' },
  errorText: { color: colors.danger, backgroundColor: colors.dangerSoft, padding: 9, fontSize: 12, textAlign: 'center' },
  composer: { paddingHorizontal: 14, paddingTop: 7, paddingBottom: 9, backgroundColor: colors.card },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 3,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.background,
  },
  inputFocused: { borderColor: colors.primary },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 106,
    paddingHorizontal: 11,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  sendButton: {
    backgroundColor: colors.primary,
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { backgroundColor: colors.surface },
  counter: { textAlign: 'right', color: colors.textMuted, fontSize: 10, marginTop: 4, marginRight: 6 },
  menuButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  safetyPanel: { margin: 12, padding: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  safetyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  safetyTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  safetyText: { color: colors.textMuted, fontSize: 12, marginTop: 3 },
  closeSafety: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  reportInput: { minHeight: 68, maxHeight: 120, borderWidth: 1, borderColor: colors.border, borderRadius: 10, color: colors.text, padding: 10, marginTop: 12, textAlignVertical: 'top' },
  safetyActions: { flexDirection: 'row', marginTop: 10, gap: 8 },
  reportButton: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: colors.surface },
  reportButtonText: { color: colors.text, fontWeight: '700', fontSize: 13 },
  blockButton: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: colors.dangerSoft },
  blockButtonText: { color: colors.danger, fontWeight: '700', fontSize: 13 },
  safetyError: { color: colors.danger, fontSize: 12, marginTop: 8 },
  blockedNotice: { backgroundColor: colors.warningSoft, padding: 10, borderTopWidth: 1, borderTopColor: colors.border },
  blockedText: { color: colors.text, fontSize: 12, textAlign: 'center' },
});

