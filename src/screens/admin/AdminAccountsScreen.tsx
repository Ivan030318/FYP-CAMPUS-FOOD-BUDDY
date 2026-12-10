import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { subscribeToSuspensions, restoreAccount } from '../../services/suspensionService';
import { getUsersByIds } from '../../services/userService';
import { Button } from '../../components/Button';
import { LoadError } from '../../components/LoadError';
import { ScreenHeading } from '../../components/ScreenHeading';
import { Notice } from '../../components/Notice';
import { EmptyState } from '../../components/EmptyState';
import { useConfirmAction } from '../../components/ConfirmAction';
import { colors } from '../../theme/colors';
import type { AccountSuspension, PublicUserProfile } from '../../types';

export default function AdminAccountsScreen() {
  const [suspensions, setSuspensions] = useState<AccountSuspension[]>([]);
  const [usersById, setUsersById] = useState<Record<string, PublicUserProfile>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [feedback, setFeedback] = useState<{ message: string; tone: 'error' | 'success' }>();
  const { confirm, dialog } = useConfirmAction();

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    return subscribeToSuspensions(
      (items) => { setSuspensions(items); setLoading(false); },
      () => { setLoadError(true); setLoading(false); }
    );
  }, [retryKey]);

  useEffect(() => {
    if (suspensions.length) {
      getUsersByIds(suspensions.map((item) => item.user_id)).then(setUsersById).catch(() => undefined);
    }
  }, [suspensions]);

  const confirmRestore = (item: AccountSuspension, name: string) => {
    confirm({ title: `Restore ${name}?`, message: 'This will give the student access to the app again.',
      confirmLabel: 'Restore account', onConfirm: () => { void handleRestore(item.user_id); } });
  };

  const handleRestore = async (userId: string) => {
    setRestoringId(userId);
    setFeedback(undefined);
    try {
      await restoreAccount(userId);
      setFeedback({ message: 'Account restored', tone: 'success' });
    } catch (error: any) {
      setFeedback({ message: 'Could not restore this account. Please try again.', tone: 'error' });
    } finally {
      setRestoringId(null);
    }
  };

  if (loading) return <View style={styles.centered}><ActivityIndicator color={colors.primary} /></View>;
  if (loadError) return <LoadError title="Could not load suspended accounts" onRetry={() => setRetryKey((key) => key + 1)} />;

  return (
    <View style={styles.screen}>
    {feedback ? <View style={styles.feedback}><Notice {...feedback} /></View> : null}
    <FlatList
      data={suspensions}
      keyExtractor={(item) => item.user_id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={<View style={styles.header}><ScreenHeading title="Account Safety" icon="shield-checkmark-outline" /></View>}
      ListEmptyComponent={<EmptyState icon="shield-checkmark-outline" title="No suspended accounts" />}
      renderItem={({ item }) => {
        const name = usersById[item.user_id]?.display_name ?? 'Student account';
        return <View style={styles.card}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.reason} numberOfLines={3}>{item.reason}</Text>
          <Text style={styles.date}>Suspended {new Date(item.suspended_at).toLocaleDateString()}</Text>
          <Button title="Restore account" variant="outline" onPress={() => confirmRestore(item, name)} disabled={!!restoringId} loading={restoringId === item.user_id} style={styles.button} />
        </View>;
      }}
    />{dialog}</View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  feedback: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 10 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  list: { flexGrow: 1, padding: 20, width: '100%', maxWidth: 880, alignSelf: 'center' },
  header: { paddingBottom: 20 },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, marginBottom: 12 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700' },
  reason: { color: colors.text, fontSize: 13, lineHeight: 19, marginTop: 8 },
  date: { color: colors.textMuted, fontSize: 12, marginTop: 8 },
  button: { marginTop: 14, paddingVertical: 11 },
});
