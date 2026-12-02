import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { hasUnreadMessage, subscribeToMyChats } from '../../services/chatService';
import { getUsersByIds } from '../../services/userService';
import { Avatar } from '../../components/Avatar';
import { colors } from '../../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import { LoadError } from '../../components/LoadError';
import type { Chat, PublicUserProfile } from '../../types';
import type { ChatsStackParamList } from '../../navigation/MainTabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = NativeStackScreenProps<ChatsStackParamList, 'ChatList'>;

function formatTime(ts: number): string {
  const date = new Date(ts);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
    ' ' +
    date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export default function ChatListScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { firebaseUser, profile } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [usersById, setUsersById] = useState<Record<string, PublicUserProfile>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const visibleChats = useMemo(() => chats.filter((chat) => {
    const otherUserId = chat.user_ids.find((id) => id !== firebaseUser?.uid);
    return !otherUserId || !profile?.blocked_users.includes(otherUserId);
  }), [chats, firebaseUser, profile]);

  useEffect(() => {
    if (!firebaseUser) return;
    setLoading(true);
    setLoadError(false);
    const unsubscribe = subscribeToMyChats(
      firebaseUser.uid,
      (list) => {
        setChats(list);
        setLoading(false);
      },
      () => {
        setLoadError(true);
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [firebaseUser, retryKey]);

  useEffect(() => {
    const otherIds = Array.from(
      new Set(visibleChats.flatMap((c) => c.user_ids).filter((id) => id !== firebaseUser?.uid))
    );
    if (otherIds.length === 0) return;
    getUsersByIds(otherIds).then(setUsersById);
  }, [visibleChats, firebaseUser]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setRetryKey((key) => key + 1);
  }, []);

  useEffect(() => {
    if (!loading) setRefreshing(false);
  }, [loading]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (loadError) return <LoadError title="Could not load chats" onRetry={() => setRetryKey((key) => key + 1)} />;

  return (
    <FlatList
      data={visibleChats}
      keyExtractor={(item) => item.chat_id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={[styles.intro, { paddingTop: insets.top + 14 }]}>
          <Text style={styles.kicker}>FOOD BUDDY</Text>
          <Text style={styles.title}>Messages</Text>
          <Text style={styles.introText}>Your conversations, all in one place.</Text>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.centered}>
          <View style={styles.emptyIcon}><Ionicons name="chatbubble-ellipses-outline" size={27} color={colors.primary} /></View>
          <Text style={styles.emptyTitle}>No conversations yet</Text>
          <Text style={styles.emptyText}>Once a food buddy request is accepted, you can start planning your next meal here.</Text>
        </View>
      }
      renderItem={({ item }) => {
        const otherId = item.user_ids.find((id) => id !== firebaseUser?.uid);
        const other = otherId ? usersById[otherId] : undefined;
        const otherName = other?.display_name ?? 'Student';
        const unread = firebaseUser ? hasUnreadMessage(item, firebaseUser.uid) : false;
        return (
          <Pressable
            style={styles.card}
            onPress={() =>
              navigation.navigate('ChatRoom', {
                chatId: item.chat_id,
                otherUserName: otherName,
                otherUserId: otherId ?? '',
              })
            }
          >
            <Avatar name={otherName} uri={other?.profile_photo_url} size={54} />
            <View style={styles.cardBody}>
              <View style={styles.rowBetween}>
                <Text style={[styles.name, unread && styles.nameUnread]} numberOfLines={1}>{otherName}</Text>
                <Text style={styles.time}>{formatTime(item.last_message_time)}</Text>
              </View>
              <Text style={[styles.preview, unread && styles.previewUnread]} numberOfLines={1}>
                {item.last_message_preview}
              </Text>
              {unread ? <View style={styles.unreadDot} /> : null}
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 6 },
  emptyText: { color: colors.textMuted, textAlign: 'center', lineHeight: 20, maxWidth: 280 },
  list: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 112, flexGrow: 1, width: '100%', maxWidth: 680, alignSelf: 'center' },
  intro: { paddingBottom: 24 },
  kicker: { fontSize: 11, fontWeight: '800', color: colors.primary, letterSpacing: 2, marginBottom: 20 },
  title: { fontSize: 34, letterSpacing: -1, fontWeight: '700', color: colors.text },
  introText: { fontSize: 13, color: colors.textMuted, marginTop: 5 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: colors.card,
    borderRadius: 18,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardBody: { marginLeft: 12, flex: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  name: { flex: 1, marginRight: 8, fontSize: 16, fontWeight: '600', color: colors.text },
  nameUnread: { color: colors.primary },
  time: { fontSize: 11, color: colors.textMuted },
  preview: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  previewUnread: { color: colors.text, fontWeight: '600' },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, position: 'absolute', right: 0, bottom: 4 },
});

