import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { resolveReport, subscribeToReports, suspendReportedAccount } from '../../services/reportService';
import { useBuddyProfiles } from '../../components/useBuddyProfiles';
import { searchReports } from '../../services/adminOverview';
import { AdminSearch } from './AdminSearch';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AdminStackParamList } from '../../navigation/AdminNavigator';
import { Button } from '../../components/Button';
import { LoadError } from '../../components/LoadError';
import { ScreenHeading } from '../../components/ScreenHeading';
import { Notice } from '../../components/Notice';
import { EmptyState } from '../../components/EmptyState';
import { useConfirmAction } from '../../components/ConfirmAction';
import { colors } from '../../theme/colors';
import type { Report } from '../../types';

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function AdminReportsScreen({ route }: NativeStackScreenProps<AdminStackParamList, 'AdminReports'>) {
  const { firebaseUser } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState('');
  const { confirm, dialog } = useConfirmAction();
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [suspendingId, setSuspendingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'pending' | 'resolved' | 'all'>(route.params?.filter ?? 'pending');
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    const unsubscribe = subscribeToReports(
      (items) => {
        setReports(items);
        setLoading(false);
      },
      () => {
        setLoadError(true);
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [retryKey]);

  const usersById = useBuddyProfiles(reports.flatMap(r => [r.reporter_id, r.reported_user_id]), retryKey);
  const pendingCount = useMemo(() => reports.filter(report => report.status === 'pending').length, [reports]);
  const selected = useMemo(() => filter === 'all' ? reports : reports.filter(r => r.status === filter), [reports, filter]);
  const visibleReports = useMemo(() => searchReports(selected, usersById, search), [selected, usersById, search]);

  const handleResolve = async (reportId: string) => {
    if (!firebaseUser) return;
    setResolvingId(reportId);
    setError('');
    setOutcome('');
    try {
      await resolveReport(reportId, firebaseUser.uid);
      setOutcome('Report marked as resolved');
    } catch (err: any) {
      const message = err?.message ?? 'Could not update this report.';
      setError(message);
    } finally {
      setResolvingId(null);
    }
  };

  const confirmSuspend = (report: Report, studentName: string) => {
    if (!firebaseUser) return;
    confirm({ title: `Suspend ${studentName}?`, message: 'They won’t be able to use Discover, requests, or chats until an admin restores access.',
      confirmLabel: 'Suspend account', danger: true, onConfirm: () => { void handleSuspend(report); } });
  };

  const handleSuspend = async (report: Report) => {
    if (!firebaseUser) return;
    setSuspendingId(report.report_id);
    setError('');
    setOutcome('');
    try {
      await suspendReportedAccount(report, firebaseUser.uid);
      setOutcome('Account suspended and report resolved');
    } catch (err: any) {
      const message = err?.message ?? 'Could not suspend this account.';
      setError(message);
    } finally {
      setSuspendingId(null);
    }
  };

  if (!firebaseUser) return null;
  if (loading) return <View style={styles.centered}><ActivityIndicator color={colors.primary} /></View>;
  if (loadError) return <LoadError title="Could not load reports" onRetry={() => setRetryKey((key) => key + 1)} />;

  return (
    <View style={styles.screen}>
    {error || outcome ? <View style={styles.feedback}><Notice message={error || outcome} tone={error ? 'error' : 'success'} /></View> : null}
    <FlatList
      data={visibleReports}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      keyExtractor={(item) => item.report_id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <View style={styles.intro}>
          <ScreenHeading title="Reports" icon="flag-outline" />
          <AdminSearch value={search} onChange={setSearch} count={visibleReports.length} total={selected.length} />
          <View style={styles.filters}>
            {(['pending', 'resolved', 'all'] as const).map((option) => (
              <Pressable
                key={option}
                onPress={() => setFilter(option)}
                accessibilityRole="tab"
                accessibilityState={{ selected: filter === option }}
                style={[styles.filter, filter === option && styles.filterActive]}
              >
                <Text style={[styles.filterText, filter === option && styles.filterTextActive]}>
                  {option === 'all' ? `All (${reports.length})` : option === 'pending' ? `Pending (${pendingCount})` : `Resolved (${reports.length - pendingCount})`}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      }
      ListEmptyComponent={search.trim()
        ? <EmptyState icon="search-outline" title="No matching reports" action={{ label: 'Clear search', onPress: () => setSearch('') }} />
        : <EmptyState icon="flag-outline" title={filter === 'all' ? 'No reports' : `No ${filter} reports`} />}
      renderItem={({ item }) => {
        const reporter = usersById[item.reporter_id]?.display_name ?? 'Unknown student';
        const reported = usersById[item.reported_user_id]?.display_name ?? 'Unknown student';
        const pending = item.status === 'pending';
        return (
          <View style={styles.card}>
            <View style={styles.row}><Text style={[styles.status, !pending && styles.statusResolved]}>{pending ? 'Pending' : 'Resolved'}</Text><Text style={styles.date}>{formatDate(item.submitted_at)}</Text></View>
            <Text style={styles.label}>Reported student</Text><Text style={styles.name}>{reported}</Text>
            <Text style={styles.label}>Submitted by</Text><Text style={styles.value}>{reporter}</Text>
            <Text style={styles.label}>Reason</Text><Text style={styles.reason}>{item.reason}</Text>
            {!pending && item.resolved_at ? <Text style={styles.resolvedNote}>Resolved {formatDate(item.resolved_at)}</Text> : null}
            {pending ? <>
              <Button title="Suspend account" variant="danger" onPress={() => confirmSuspend(item, reported)} disabled={!!(suspendingId || resolvingId)} loading={suspendingId === item.report_id} style={styles.button} />
              <Button title="Mark as resolved" variant="outline" onPress={() => handleResolve(item.report_id)} disabled={!!(suspendingId || resolvingId)} loading={resolvingId === item.report_id} style={styles.secondaryButton} />
            </> : null}
          </View>
        );
      }}
    />{dialog}</View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  feedback: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 10 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  list: { padding: 20, flexGrow: 1, width: '100%', maxWidth: 880, alignSelf: 'center' },
  intro: { paddingBottom: 20 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  filter: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 11, backgroundColor: colors.card },
  filterActive: { backgroundColor: colors.primarySoft, borderColor: '#BCC8FA' },
  filterText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: colors.primaryDark },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  status: { fontSize: 12, fontWeight: '800', color: colors.warning, backgroundColor: colors.warningSoft, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
  statusResolved: { color: colors.success, backgroundColor: colors.secondarySoft },
  date: { fontSize: 11, color: colors.textMuted },
  label: { fontSize: 11, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', marginTop: 10 },
  name: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 2 },
  value: { fontSize: 14, color: colors.text, marginTop: 2 },
  reason: { fontSize: 14, color: colors.text, lineHeight: 20, marginTop: 4 },
  resolvedNote: { fontSize: 12, color: colors.success, fontWeight: '600', marginTop: 14 },
  button: { marginTop: 16, paddingVertical: 11 },
  secondaryButton: { marginTop: 8, paddingVertical: 11 },
});
