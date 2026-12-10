import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { subscribeToMyRequests } from '../../services/requestService';
import { subscribeToMyChats } from '../../services/chatService';
import { getUsersByIds } from '../../services/userService';
import { Avatar } from '../../components/Avatar';
import { colors } from '../../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import { LoadError } from '../../components/LoadError';
import { ScreenHeading } from '../../components/ScreenHeading';
import { EmptyState } from '../../components/EmptyState';
import type { MainTabParamList } from '../../navigation/MainTabs';
import type { Chat, FoodBuddyRequest, PublicUserProfile } from '../../types';

type UpdateItem = {
  id: string;
  kind: 'request' | 'accepted' | 'rejected' | 'chat';
  otherUserId: string;
  timestamp: number;
  detail: string;
  chatId?: string;
  requestTab?: 'incoming' | 'outgoing';
};

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
    ' · ' +
    date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export default function UpdatesScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const { firebaseUser, profile } = useAuth();
  const [requests, setRequests] = useState<FoodBuddyRequest[]>([]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [usersById, setUsersById] = useState<Record<string, PublicUserProfile>>({});
  const [requestsLoaded, setRequestsLoaded] = useState(false);
  const [chatsLoaded, setChatsLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!firebaseUser) return;
    setRequestsLoaded(false);
    setLoadError(false);
    return subscribeToMyRequests(
      firebaseUser.uid,
      (items) => {
        setRequests(items);
        setRequestsLoaded(true);
      },
      () => {
        setLoadError(true);
        setRequestsLoaded(true);
      }
    );
  }, [firebaseUser, retryKey]);

  useEffect(() => {
    if (!firebaseUser) return;
    setChatsLoaded(false);
    setLoadError(false);
    return subscribeToMyChats(
      firebaseUser.uid,
      (items) => {
        setChats(items);
        setChatsLoaded(true);
      },
      () => {
        setLoadError(true);
        setChatsLoaded(true);
      }
    );
  }, [firebaseUser, retryKey]);

  const updates = useMemo<UpdateItem[]>(() => {
    if (!firebaseUser) return [];
    const chatByRequest = new Map(chats.map(chat => [chat.request_id, chat.chat_id]));
    const requestUpdates = requests.flatMap((request): UpdateItem[] => {
      const received = request.recipient_id === firebaseUser.uid;
      const otherUserId = received ? request.requester_id : request.recipient_id;
      if (profile?.blocked_users.includes(otherUserId)) return [];
      const kind: UpdateItem['kind'] = request.status === 'pending'
        ? 'request'
        : request.status === 'accepted'
          ? 'accepted'
          : 'rejected';
      const detail = request.status === 'pending'
        ? received ? 'sent you a food buddy request' : 'Your food buddy request is pending'
        : request.status === 'accepted'
          ? received ? 'You accepted this food buddy request' : 'accepted your food buddy request'
          : received ? 'You declined this food buddy request' : 'declined your food buddy request';
      return [{ id: `request-${request.request_id}`, kind, otherUserId, timestamp: request.responded_at ?? request.created_at, detail,
        chatId: request.status === 'accepted' ? chatByRequest.get(request.request_id) : undefined,
        requestTab: !received ? 'outgoing' : request.status === 'pending' ? 'incoming' : undefined }];
    });
    const chatUpdates = chats.flatMap((chat) => {
      if (!chat.last_message_sender_id || chat.last_message_sender_id === firebaseUser.uid) return [];
      const otherUserId = chat.user_ids.find((id) => id !== firebaseUser.uid);
      if (!otherUserId || profile?.blocked_users.includes(otherUserId)) return [];
      return [{
        id: `chat-${chat.chat_id}`,
        kind: 'chat' as const,
        otherUserId,
        timestamp: chat.last_message_time,
        detail: chat.last_message_preview,
        chatId: chat.chat_id,
      }];
    });
    return [...requestUpdates, ...chatUpdates].sort((a, b) => b.timestamp - a.timestamp);
  }, [requests, chats, firebaseUser, profile]);

  useEffect(() => {
    const ids = Array.from(new Set(updates.map((item) => item.otherUserId)));
    let active = true;
    if (ids.length) void getUsersByIds(ids).then(users => { if (active) setUsersById(users); });
    return () => { active = false; };
  }, [updates]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setRetryKey((key) => key + 1);
  }, []);

  useEffect(() => {
    if (requestsLoaded && chatsLoaded) setRefreshing(false);
  }, [requestsLoaded, chatsLoaded]);

  if (loadError) {
    return <LoadError title="Could not load updates" onRetry={() => setRetryKey((key) => key + 1)} />;
  }

  if (!requestsLoaded || !chatsLoaded) {
    return <View style={styles.centered}><ActivityIndicator color={colors.primary} /></View>;
  }

  return (
    <FlatList
      data={updates}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      ListHeaderComponent={<View style={[styles.intro, { paddingTop: insets.top + 14 }]}><ScreenHeading title="Updates" icon="notifications-outline" /></View>}
      ListEmptyComponent={<EmptyState icon="notifications-outline" title="You’re all caught up" />}
      renderItem={({ item }) => {
        const other = usersById[item.otherUserId];
        const otherName = other?.display_name ?? 'Student';
        const { chatId, requestTab } = item;
        const open = chatId
          ? () => navigation.navigate('ChatsTab', { screen: 'ChatRoom', initial: false, params: { chatId, otherUserName: otherName, otherUserId: item.otherUserId } })
          : requestTab ? () => navigation.navigate('RequestsTab', { screen: 'RequestsList', initial: false, params: { tab: requestTab } }) : undefined;
        const content = <>
            <View>
              <Avatar name={otherName} uri={other?.profile_photo_url} />
              <View style={[styles.updateMark, item.kind === 'accepted' && styles.acceptedMark]}>
                <Ionicons name={item.kind === 'chat' ? 'chatbubble' : item.kind === 'accepted' ? 'checkmark' : item.kind === 'rejected' ? 'close' : 'person-add'} size={11}
                  color={item.kind === 'accepted' ? colors.success : colors.primaryDark} />
              </View>
            </View>
            <View style={styles.body}>
              <View style={styles.row}><Text style={styles.name}>{otherName}</Text><Text style={styles.time}>{formatTime(item.timestamp)}</Text></View>
              <Text style={styles.detail} numberOfLines={2}>{item.detail}</Text>
            </View>
            {open ? <Ionicons name="chevron-forward" size={16} color={colors.textMuted} /> : null}
          </>;
        return open
          ? <Pressable accessibilityRole="button" accessibilityLabel={`${otherName}: ${item.detail}`} onPress={open} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>{content}</Pressable>
          : <View style={styles.card}>{content}</View>;
      }}
    />
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  list: { paddingHorizontal: 20, paddingBottom: 28, flexGrow: 1, width: '100%', maxWidth: 880, alignSelf: 'center' },
  intro: { paddingBottom: 16 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 15, marginBottom: 8 },
  updateMark: { position: 'absolute', right: -3, bottom: -2, borderWidth: 2, borderColor: colors.card, width: 20, height: 20, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  acceptedMark: { backgroundColor: colors.secondarySoft },
  pressed: { opacity: 0.7 },
  body: { flex: 1, marginLeft: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 15, fontWeight: '800', color: colors.text },
  time: { fontSize: 10, color: colors.textMuted },
  detail: { fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
});


