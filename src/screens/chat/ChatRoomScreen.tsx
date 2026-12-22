import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  StyleSheet,
  Platform,
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { markChatRead, sendMessage } from '../../services/chatService';
import { firestore } from '../../config/firebase';
import { getEarlierMessages, mergeLivePage, mergeMessages, MESSAGE_PAGE_SIZE, subscribeToMessages, type MessagePage } from '../../services/chatMessages';
import { submitReport } from '../../services/reportService';
import { blockUser } from '../../services/userService';
import { LoadError } from '../../components/LoadError';
import { Notice } from '../../components/Notice';
import { useConfirmAction } from '../../components/ConfirmAction';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import type { Message } from '../../types';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList, ChatsStackParamList } from '../../navigation/MainTabs';
import { LiveArrival } from '../../components/LiveArrival';
import { ProfileAvatar } from '../../components/ProfilePhoto';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { ChatKeyboardView } from './ChatKeyboardView';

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

export default function ChatRoomScreen(props: Props) {
  return <Conversation key={props.route.params.chatId} {...props} />;
}

function Conversation({ route, navigation }: Props) {
  const { chatId, otherUserId, otherUserName } = route.params;
  const isFocused = useIsFocused();
  const { firebaseUser, profile, refreshProfile } = useAuth();
  const [history, setHistory] = useState<MessagePage | null>(null);
  const messages = history?.messages ?? [];
  const messagesReady = !!history;
  const hasEarlier = !!history?.hasEarlier;
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [earlierError, setEarlierError] = useState(false);
  const [readingFrom, setReadingFrom] = useState<string | null>(null);
  const following = useRef(true);
  const readAt = useRef<number | undefined>(undefined);
  const paging = useRef(false);
  const pageVersion = useRef(0);
  const position = useRef({ offset: 0, height: 0 });
  const prepend = useRef<{ offset: number; height: number } | null>(null);
  const [draft, setDraft] = useState('');
  const [composerFocused, setComposerFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [safety, setSafety] = useState<'menu' | 'report' | null>(null);
  const [reportSent, setReportSent] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [safetyError, setSafetyError] = useState('');
  const { confirm, dialog } = useConfirmAction();
  const listRef = useRef<FlatList<Message>>(null);
  const composerRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const isBlocked = profile?.blocked_users.includes(otherUserId) ?? false;
  const canSend = !!draft.trim() && !sending && !isBlocked;
  const greeting = `Hi ${otherUserName.trim().split(/\s+/)[0] || 'there'}!`;
  const latestMessage = messagesReady ? messages[messages.length - 1] : undefined;
  const uid = firebaseUser?.uid;

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => <Pressable onPress={() => { setSafetyError(''); setSafety(current => current ? null : 'menu'); }} accessibilityRole="button" accessibilityLabel="Chat safety options" style={styles.menuButton}>
        <Ionicons name="ellipsis-horizontal" size={23} color={colors.primaryDark} />
      </Pressable>,
    });
  }, [navigation]);

  useEffect(() => {
    const version = ++pageVersion.current;
    let live = false;
    setLoadError('');
    setHistory(null);
    setEarlierError(false);
    setLoadingEarlier(false);
    setReadingFrom(null);
    following.current = true;
    paging.current = false;
    prepend.current = null;
    position.current = { offset: 0, height: 0 };
    const unsubscribe = subscribeToMessages(firestore, chatId, (page, cached) => {
      if (pageVersion.current !== version || (live && cached)) return;
      const firstServerPage = !live && !cached;
      if (!cached) live = true;
      setHistory(previous => firstServerPage ? page : mergeLivePage(previous, page));
    }, () => {
      if (pageVersion.current === version) setLoadError('Could not load messages. Check your connection and try again.');
    });
    return () => {
      ++pageVersion.current;
      unsubscribe();
    };
  }, [chatId, uid, retryKey]);

  const loadEarlier = async () => {
    if (!messages[0] || !hasEarlier || paging.current) return;
    const version = pageVersion.current;
    paging.current = true;
    setLoadingEarlier(true);
    setEarlierError(false);
    try {
      const before = messages[0];
      const page = await getEarlierMessages(firestore, chatId, before);
      if (pageVersion.current !== version) return;
      if (page.messages.length) {
        // Native lists preserve the first visible item. Web needs a scroll offset.
        if (Platform.OS === 'web') prepend.current = { ...position.current };
      }
      setHistory(previous => previous?.messages[0]?.message_id === before.message_id ? {
        messages: mergeMessages(previous.messages, page.messages), hasEarlier: page.hasEarlier,
      } : previous);
    } catch {
      if (pageVersion.current === version) setEarlierError(true);
    } finally {
      if (pageVersion.current === version) {
        paging.current = false;
        setLoadingEarlier(false);
      }
    }
  };

  const jumpToLatest = () => {
    following.current = true;
    setReadingFrom(null);
    listRef.current?.scrollToEnd({ animated: false });
  };

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = nativeEvent;
    const offset = Math.max(0, contentOffset.y);
    const movingUp = offset < position.current.offset;
    position.current.offset = offset;
    const nearBottom = contentSize.height - layoutMeasurement.height - offset <= 48;
    if (following.current !== nearBottom) {
      following.current = nearBottom;
      setReadingFrom(nearBottom ? null : latestMessage?.message_id ?? '');
    }
    if (!nearBottom && movingUp && offset < 60 && !earlierError) void loadEarlier();
  };

  const onContentSizeChange = (_width: number, height: number) => {
    position.current.height = height;
    const before = prepend.current;
    prepend.current = null;
    if (before && !following.current) {
      listRef.current?.scrollToOffset({ offset: Math.max(0, before.offset + height - before.height), animated: false });
    } else if (following.current) {
      listRef.current?.scrollToEnd({ animated: false });
    }
  };

  const readThrough = latestMessage?.sent_at;
  const latestSender = latestMessage?.sender_id;
  useEffect(() => {
    if (readingFrom !== null || !isFocused || isBlocked || loadError || !uid || readThrough === undefined
      || latestSender === uid || (readAt.current !== undefined && readAt.current >= readThrough)) return;
    readAt.current = readThrough;
    void markChatRead(chatId, uid, readThrough).catch(() => {
      if (readAt.current === readThrough) readAt.current = undefined;
    });
  }, [chatId, uid, isFocused, isBlocked, loadError, readThrough, latestSender, readingFrom]);

  if (loadError) {
    return <LoadError title="Could not load messages" message={loadError} onRetry={() => setRetryKey((key) => key + 1)} />;
  }

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || !firebaseUser || isBlocked || sending) return;
    setSendError('');
    setSending(true);
    try {
      await sendMessage(chatId, firebaseUser.uid, text);
      setDraft('');
      jumpToLatest();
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
      setSafety(null);
      setReportSent(true);
    } catch (error: any) {
      setSafetyError(error?.code === 'permission-denied' ? 'Could not submit. Confirm the latest Firestore Rules are published.' : error?.message ?? 'Could not submit this report.');
    } finally {
      setReporting(false);
    }
  };

  const confirmBlock = () => {
    confirm({ title: `Block ${otherUserName}?`, message: 'This conversation will be hidden and you won’t be able to message each other.',
      confirmLabel: 'Block user', danger: true, onConfirm: () => { void handleBlock(); } });
  };

  const handleBlock = async () => {
    if (!firebaseUser) return;
    setSafetyError('');
    setBlocking(true);
    try {
      await blockUser(firebaseUser.uid, otherUserId);
      await refreshProfile();
      setSafety(null);
      navigation.goBack();
    } catch (error: any) {
      setSafetyError(error?.code === 'permission-denied' ? 'Could not block. Confirm the latest Firestore Rules are published.' : error?.message ?? 'Could not block this user.');
    } finally {
      setBlocking(false);
    }
  };

  return (
    <ChatKeyboardView focused={isFocused} style={styles.flex}>
      {firebaseUser && otherUserId && !isBlocked && isFocused ? <LiveArrival key={chatId}
        onDiscover={() => navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate('MatchesTab', { screen: 'MatchList' })}
        chatId={chatId} uid={firebaseUser.uid} otherUid={otherUserId} otherName={otherUserName} /> : null}
      <FlatList
        ref={listRef}
        style={styles.messageList}
        data={messagesReady ? messages : []}
        keyExtractor={(item) => item.message_id}
        contentContainerStyle={styles.list}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={MESSAGE_PAGE_SIZE}
        onScroll={onScroll}
        scrollEventThrottle={32}
        maintainVisibleContentPosition={{ minIndexForVisible: hasEarlier ? 1 : 0 }}
        onContentSizeChange={onContentSizeChange}
        ListHeaderComponent={hasEarlier ? <Pressable onPress={() => void loadEarlier()}
          accessibilityRole="button" disabled={loadingEarlier} style={styles.earlier}>
          {loadingEarlier ? <ActivityIndicator color={colors.primary} /> :
            <Text style={styles.greetingText}>{earlierError ? 'Couldn’t load earlier messages. Retry' : 'Load earlier messages'}</Text>}
        </Pressable> : undefined}
        ListEmptyComponent={messagesReady ? <View style={styles.empty}>
          {!isBlocked ? <>
            <View style={styles.emptyAvatar}><ProfileAvatar uid={otherUserId} name={otherUserName} size={47} /></View>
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
      {readingFrom !== null && latestMessage ? (
        <Pressable onPress={jumpToLatest} accessibilityRole="button" style={styles.jump}>
          <Ionicons name="arrow-down" size={17} color={colors.primaryDark} />
          <Text accessibilityLiveRegion="polite" style={styles.greetingText}>
            {readingFrom === latestMessage.message_id ? 'Jump to latest' : 'New messages'}
          </Text>
        </Pressable>
      ) : null}
      {reportSent ? <Notice message="Report submitted" style={styles.reportNotice} /> : null}
      {safety ? <View style={styles.safetyPanel}>
        <View style={styles.safetyHeader}><Text style={styles.safetyTitle}>{safety === 'report' ? 'Report user' : 'Chat safety'}</Text><Pressable accessibilityRole="button" onPress={() => setSafety(null)} style={styles.closeControl}><Text style={styles.closeSafety}>Close</Text></Pressable></View>
        {safety === 'report' ? <TextInput accessibilityLabel="Report reason" value={reportReason} onChangeText={setReportReason} placeholder="Describe the issue…" placeholderTextColor={colors.textMuted} style={styles.reportInput} multiline maxLength={1000} editable={!reporting} /> : null}
        {safetyError ? <Notice message={safetyError} tone="error" /> : null}
        <View style={styles.safetyActions}>
          {safety === 'report' ? <Button title="Submit report" onPress={handleReport} loading={reporting} /> : <>
            {!reportSent ? <Button title="Report user" variant="outline" onPress={() => { setSafetyError(''); setSafety('report'); }} disabled={blocking} /> : null}
            <Button title="Block user" variant="danger" onPress={confirmBlock} loading={blocking} />
          </>}
        </View>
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
      {dialog}
    </ChatKeyboardView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.card, width: '100%', maxWidth: 860, alignSelf: 'center' },
  messageList: { flex: 1, minHeight: 0 },
  earlier: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  jump: { flexDirection: 'row', gap: 6, alignSelf: 'center', alignItems: 'center', paddingHorizontal: 16,
    minHeight: 44, marginVertical: 4, borderRadius: 24, backgroundColor: colors.primarySoft },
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
  safetyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  safetyTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  closeControl: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  reportNotice: { marginHorizontal: 12, marginBottom: 8 },
  closeSafety: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  reportInput: { minHeight: 68, maxHeight: 120, borderWidth: 1, borderColor: colors.border, borderRadius: 10, color: colors.text, padding: 10, marginTop: 12, textAlignVertical: 'top' },
  safetyActions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 8 },
  blockedNotice: { backgroundColor: colors.warningSoft, padding: 10, borderTopWidth: 1, borderTopColor: colors.border },
  blockedText: { color: colors.text, fontSize: 12, textAlign: 'center' },
});

