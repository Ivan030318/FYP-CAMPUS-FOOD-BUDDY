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
import { ScreenHeading } from '../../components/ScreenHeading';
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
  const [unreadOnly, setUnreadOnly] = useState(false);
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

  const shownChats = unreadOnly && firebaseUser
    ? visibleChats.filter(chat => hasUnreadMessage(chat, firebaseUser.uid))
    : visibleChats;

  return (
    <FlatList
      data={shownChats}
      keyExtractor={(item) => item.chat_id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={[styles.intro, { paddingTop: insets.top + 14 }]}>
          <ScreenHeading title="Chats" icon="chatbubble-ellipses-outline" />
          <View style={styles.filters}>
            {(['All', 'Unread'] as const).map(label => {
              const selected = unreadOnly === (label === 'Unread');
              return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }} style={[styles.filter, selected && styles.filterActive]} onPress={() => setUnreadOnly(label === 'Unread')}>
                <Text style={[styles.filterText, selected && styles.filterTextActive]}>{label}</Text>
              </Pressable>;
            })}
          </View>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <View style={styles.emptyIcon}><Ionicons name="chatbubbles-outline" color={colors.primary} size={23} /></View>
          <Text style={styles.emptyTitle}>{unreadOnly ? 'No unread messages' : 'No conversations yet'}</Text>
          {!unreadOnly ? <Text style={styles.emptyText}>Accepted buddy requests turn into chats.</Text> : null}
        </View>
      }
      renderItem={({ item }) => {
        const otherId = item.user_ids.find((id) => id !== firebaseUser?.uid);
        const other = otherId ? usersById[otherId] : undefined;
        const otherName = other?.display_name ?? 'Student';
        const unread = firebaseUser ? hasUnreadMessage(item, firebaseUser.uid) : false;
        return (
          <Pressable
            style={({ pressed }) => [styles.card, unread && styles.cardUnread, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${unread ? 'Unread chat with' : 'Chat with'} ${otherName}`}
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
            </View>
            {unread ? <View style={styles.unreadDot} /> : <Ionicons name="chevron-forward" size={16} color={colors.textMuted} style={styles.chevron} />}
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
  emptyText: { color: colors.textMuted, lineHeight: 20 },
  empty: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, padding: 24, borderRadius: 16, alignItems: 'center' },
  list: { paddingHorizontal: 20, paddingBottom: 32, flexGrow: 1, width: '100%', maxWidth: 880, alignSelf: 'center' },
  intro: { paddingBottom: 16 },
  filters: { flexDirection: 'row', gap: 8, marginTop: 12 },
  filter: { borderRadius: 11, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  filterActive: { backgroundColor: colors.primarySoft, borderColor: '#BCC8FA' },
  filterText: { color: colors.text, fontWeight: '600', fontSize: 13 },
  filterTextActive: { color: colors.primaryDark, fontWeight: '800' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    backgroundColor: colors.card,
    borderRadius: 15,
    marginBottom: 8,
    borderWidth: 1,
    borderBottomColor: colors.border,
  },
  cardUnread: { borderColor: '#BCC8FA', backgroundColor: '#F8F9FF' },
  pressed: { opacity: 0.7 },
  cardBody: { marginLeft: 12, flex: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  name: { flex: 1, marginRight: 8, fontSize: 16, fontWeight: '600', color: colors.text },
  nameUnread: { color: colors.primary },
  time: { fontSize: 11, color: colors.textMuted },
  preview: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  previewUnread: { color: colors.text, fontWeight: '600' },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginHorizontal: 4, marginLeft: 12 },
  chevron: { marginLeft: 8 },
});


