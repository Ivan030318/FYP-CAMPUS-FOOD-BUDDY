import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, Pressable, Alert, RefreshControl } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { cancelBuddyRequest, subscribeToMyRequests, respondToRequest } from '../../services/requestService';
import { getUsersByIds } from '../../services/userService';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import { LoadError } from '../../components/LoadError';
import { ScreenHeading } from '../../components/ScreenHeading';
import type { ChatsStackParamList, MainTabParamList, RequestsStackParamList } from '../../navigation/MainTabs';
import type { FoodBuddyRequest, PublicUserProfile } from '../../types';

type Tab = 'incoming' | 'outgoing';
type Props = NativeStackScreenProps<RequestsStackParamList, 'RequestsList'>;
type Outcome = { kind: 'accepted'; chat: ChatsStackParamList['ChatRoom'] } | { kind: 'declined' };

export default function RequestsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { profile, firebaseUser } = useAuth();
  const [requests, setRequests] = useState<FoodBuddyRequest[]>([]);
  const [usersById, setUsersById] = useState<Record<string, PublicUserProfile>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('incoming');
  const [responding, setResponding] = useState<{ id: string; accept: boolean } | null>(null);
  const respondingRef = useRef(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!firebaseUser) return;
    setLoading(true);
    setLoadError(false);
    const unsubscribe = subscribeToMyRequests(
      firebaseUser.uid,
      (list) => {
        setRequests(list);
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
      new Set(requests.flatMap((r) => [r.requester_id, r.recipient_id]))
    ).filter((id) => id !== firebaseUser?.uid);
    let active = true;
    if (otherIds.length) void getUsersByIds(otherIds).then(result => {
      if (active) setUsersById(result);
    });
    return () => { active = false; };
  }, [requests, firebaseUser]);

  const incoming = useMemo(
    () =>
      requests.filter((r) => r.recipient_id === firebaseUser?.uid && r.status === 'pending'),
    [requests, firebaseUser]
  );
  const outgoing = useMemo(
    () => requests.filter((r) => r.requester_id === firebaseUser?.uid),
    [requests, firebaseUser]
  );

  const handleRespond = async (request: FoodBuddyRequest, accept: boolean) => {
    if (!firebaseUser || respondingRef.current) return;
    respondingRef.current = true;
    setResponding({ id: request.request_id, accept });
    setActionError('');
    setOutcome(null);
    try {
      await respondToRequest(request, firebaseUser.uid, accept);
      setOutcome(accept ? {
        kind: 'accepted',
        chat: { chatId: request.request_id, otherUserId: request.requester_id,
          otherUserName: usersById[request.requester_id]?.display_name ?? 'Student' },
      } : { kind: 'declined' });
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      setActionError(code === 'permission-denied' ? 'Could not respond to this request. It may no longer be available.'
        : code === 'unavailable' ? 'You’re offline. Reconnect and try again.'
        : err instanceof Error ? err.message : 'Could not update this request. Please try again.');
    } finally {
      respondingRef.current = false;
      setResponding(null);
    }
  };

  const confirmCancel = (request: FoodBuddyRequest, studentName: string) => {
    Alert.alert('Cancel request?', `Your pending request to ${studentName} will be removed.`, [
      { text: 'Keep Request', style: 'cancel' },
      { text: 'Cancel Request', style: 'destructive', onPress: () => { void handleCancel(request); } },
    ]);
  };

  const handleCancel = async (request: FoodBuddyRequest) => {
    if (!firebaseUser) return;
    setCancellingId(request.request_id);
    setActionError('');
    try {
      await cancelBuddyRequest(request, firebaseUser.uid);
    } catch (err: any) {
      setActionError(err?.message ?? 'Could not cancel this request. Please try again.');
    } finally {
      setCancellingId(null);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setRetryKey((key) => key + 1);
  }, []);

  useEffect(() => {
    if (!loading) setRefreshing(false);
  }, [loading]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (loadError) return <LoadError title="Could not load requests" onRetry={() => setRetryKey((key) => key + 1)} />;

  const data = tab === 'incoming' ? incoming : outgoing;
  return (
    <View style={styles.flex}>
      <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
        <ScreenHeading title="Requests" icon="people-outline" />
      </View>
      <View style={styles.tabRow}>
        <Pressable
          onPress={() => setTab('incoming')}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'incoming' }}
          style={[styles.tab, tab === 'incoming' && styles.tabActive]}
        >
          <Text style={[styles.tabLabel, tab === 'incoming' && styles.tabLabelActive]}>Incoming</Text>
          <Text style={[styles.tabCount, tab === 'incoming' && styles.tabCountActive]}>{incoming.length}</Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('outgoing')}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'outgoing' }}
          style={[styles.tab, tab === 'outgoing' && styles.tabActive]}
        >
          <Text style={[styles.tabLabel, tab === 'outgoing' && styles.tabLabelActive]}>Sent</Text>
          <Text style={[styles.tabCount, tab === 'outgoing' && styles.tabCountActive]}>{outgoing.length}</Text>
        </Pressable>
      </View>
      {actionError ? <Text accessibilityRole="alert" style={styles.errorText}>{actionError}</Text> : null}
      {outcome ? <View style={styles.outcome}>
        <View style={styles.outcomeHeading}>
          <Ionicons name={outcome.kind === 'accepted' ? 'checkmark-circle' : 'information-circle'} size={23} color={colors.success} />
          <View style={styles.outcomeText}>
            <Text accessibilityLiveRegion="polite" style={styles.outcomeTitle}>{outcome.kind === 'accepted' ? 'Request accepted' : 'Request declined'}</Text>
            {outcome.kind === 'accepted' ? <Text style={styles.outcomeSubtitle}>Your conversation is ready.</Text> : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss request update" onPress={() => setOutcome(null)} style={styles.dismiss}>
            <Ionicons name="close" size={19} color={colors.textMuted} />
          </Pressable>
        </View>
        {outcome.kind === 'accepted' ? <Button title="Open chat" style={styles.openChat} onPress={() => {
          navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate('ChatsTab', {
            screen: 'ChatRoom', params: outcome.chat, initial: false,
          });
        }} /> : null}
      </View> : null}

      <FlatList
        data={data}
        keyExtractor={(item) => item.request_id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        ListEmptyComponent={outcome?.kind === 'accepted' && tab === 'incoming' ? undefined :
          <View style={styles.centered}>
            <View style={styles.emptyIcon}><Ionicons name={tab === 'incoming' ? 'people-outline' : 'paper-plane-outline'} size={27} color={colors.primary} /></View>
            <Text style={styles.emptyTitle}>{tab === 'incoming' ? 'No incoming requests' : 'No sent requests'}</Text>
            <Text style={styles.emptyText}>{tab === 'incoming' ? 'New buddy requests will appear here.' : 'Find someone in Discover to send a request.'}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const otherId = tab === 'incoming' ? item.requester_id : item.recipient_id;
          const other = usersById[otherId];
          const otherName = other?.display_name ?? 'Student';
          const blocked = !!profile?.blocked_users.includes(otherId);
          const summary = <>
            <Avatar name={otherName} uri={other?.profile_photo_url} />
            <View style={styles.identity}>
              <Text style={styles.name}>{otherName}</Text>
              <Text style={styles.status}>
                {tab === 'incoming' ? (other?.dining_location || 'Buddy request') : item.status.charAt(0).toUpperCase() + item.status.slice(1)}
              </Text>
            </View>
          </>;
          return (
            <View style={styles.card}>
              {blocked ? <View style={styles.profileRow}>{summary}</View> : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`View profile for ${otherName}`}
                  onPress={() => navigation.navigate('RequestProfile', { userId: otherId })}
                  style={({ pressed }) => [styles.profileRow, pressed && styles.profilePressed]}
                >
                  {summary}
                  <Text style={styles.profileLabel}>View profile</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.primary} />
                </Pressable>
              )}
              <View style={styles.cardBody}>
                {tab === 'incoming' && (
                  <View style={styles.actions}>
                    <Button
                      title="Accept"
                      onPress={() => { void handleRespond(item, true); }}
                      disabled={!!responding}
                      loading={responding?.id === item.request_id && responding.accept}
                      style={styles.actionButton}
                    />
                    <Button
                      title="Decline"
                      variant="outline"
                      onPress={() => { void handleRespond(item, false); }}
                      disabled={!!responding}
                      loading={responding?.id === item.request_id && !responding.accept}
                      style={styles.actionButton}
                    />
                  </View>
                )}
                {tab === 'outgoing' && item.status === 'pending' ? (
                  <Button title="Cancel Request" variant="outline" onPress={() => confirmCancel(item, otherName)} loading={cancellingId === item.request_id} style={styles.cancelButton} />
                ) : null}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background, width: '100%', maxWidth: 880, alignSelf: 'center' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centered: { alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 6 },
  emptyText: { color: colors.textMuted, textAlign: 'center', lineHeight: 20, maxWidth: 280 },
  hero: { paddingHorizontal: 20, paddingBottom: 12 },
  tabRow: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginBottom: 13,
    gap: 7,
  },
  tab: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, borderRadius: 11, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border },
  tabActive: { backgroundColor: colors.primarySoft, borderColor: '#BCC8FA' },
  tabLabel: {
    textAlign: 'center',
    paddingVertical: 9,
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '500',
  },
  tabLabelActive: {
    color: colors.primaryDark,
    fontWeight: '800',
  },
  tabCount: { paddingHorizontal: 6, borderRadius: 6, backgroundColor: colors.surface, color: colors.textMuted, fontSize: 11, fontWeight: '800' },
  tabCountActive: { color: colors.card, backgroundColor: colors.primaryDark },
  errorText: { color: colors.danger, backgroundColor: colors.dangerSoft, marginHorizontal: 20, marginTop: 14, borderRadius: 10, padding: 10, fontSize: 13 },
  outcome: { marginHorizontal: 20, marginBottom: 12, padding: 11, borderRadius: 14, backgroundColor: colors.secondarySoft },
  outcomeHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  outcomeText: { flex: 1, minWidth: 0 },
  outcomeTitle: { color: colors.success, fontSize: 15, fontWeight: '800' },
  outcomeSubtitle: { color: colors.text, fontSize: 13, marginTop: 2 },
  dismiss: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  openChat: { alignSelf: 'flex-start', marginLeft: 31, marginTop: 6, minHeight: 44 },
  list: { paddingHorizontal: 20, paddingBottom: 32, flexGrow: 1 },
  card: {
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: 16,
    marginBottom: 10,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  profilePressed: { opacity: 0.65 },
  identity: { flex: 1, minWidth: 0, marginLeft: 4 },
  profileLabel: { fontSize: 12, fontWeight: '700', color: colors.primary },
  cardBody: { marginLeft: 60 },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  status: { fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  actions: { flexDirection: 'row', marginTop: 11, gap: 7 },
  actionButton: { flex: 1, paddingVertical: 9, minHeight: 44, paddingHorizontal: 8 },
  cancelButton: { marginTop: 12, paddingVertical: 10 },
});


