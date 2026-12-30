import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { reportActivity } from '../../services/adminOverview';
import { subscribeToReports } from '../../services/reportService';
import { subscribeToSuspensions } from '../../services/suspensionService';
import { Button } from '../../components/Button';
import { LoadError } from '../../components/LoadError';
import { CampusBrand } from '../../components/CampusBrand';
import { colors } from '../../theme/colors';
import type { Report } from '../../types';
import type { AdminStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminHome'>;

export default function AdminHomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { logout } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [suspensionCount, setSuspensionCount] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setLoading(true);
    setSuspensionCount(null);
    setLoadError(false);
    return subscribeToReports(
      (items) => {
        setNow(Date.now());
        setReports(items);
        setLoading(false);
      },
      () => {
        setLoadError(true);
        setLoading(false);
      }
    );
  }, [retryKey]);

  useEffect(() => subscribeToSuspensions(
    (items) => setSuspensionCount(items.length),
    () => setLoadError(true)
  ), [retryKey]);

  const pendingCount = useMemo(() => reports.filter((report) => report.status === 'pending').length, [reports]);
  const resolvedCount = reports.length - pendingCount;
  const resolutionRate = reports.length ? Math.round((resolvedCount / reports.length) * 100) : 0;
  const activity = useMemo(() => reportActivity(reports, now), [reports, now]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  if (loadError) return <LoadError title="Could not load admin data" onRetry={() => setRetryKey((key) => key + 1)} onLogout={logout} />;
  if (loading || suspensionCount === null) return <View style={styles.centered}><ActivityIndicator color={colors.primary} size="large" /></View>;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.container, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 28 }]}>
      <View style={styles.header}>
        <CampusBrand reversed />
        <Text accessibilityRole="header" style={styles.title}>Admin Console</Text>
        <Text style={styles.subtitle}>Community safety and restaurant partners</Text>
      </View>

      <View style={styles.statsRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${pendingCount} pending reports`}
          onPress={() => navigation.navigate('AdminReports', { filter: 'pending' })} style={[styles.statCard, styles.pendingCard]}>
          <Feather name="inbox" size={17} color={colors.primary} />
          <Text style={styles.statNumber}>{pendingCount}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${resolvedCount} resolved reports`}
          onPress={() => navigation.navigate('AdminReports', { filter: 'resolved' })} style={styles.statCard}>
          <Feather name="check-circle" size={17} color={colors.success} />
          <Text style={styles.statNumber}>{resolvedCount}</Text>
          <Text style={styles.statLabel}>Resolved</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${suspensionCount} suspended accounts`}
          onPress={() => navigation.navigate('AdminAccounts')} style={styles.statCard}>
          <Feather name="user-x" size={17} color={colors.textMuted} />
          <Text style={styles.statNumber}>{suspensionCount}</Text>
          <Text style={styles.statLabel}>Suspended</Text>
        </Pressable>
      </View>

      <View style={styles.insightCard}>
        <View style={styles.insightRow}>
          <Text accessibilityRole="header" style={styles.insightValue}>New reports</Text>
          <Text style={styles.insightText}>Last 7 days</Text>
        </View>
        <Text style={styles.total}>{activity.total}</Text>
        <Text style={styles.insightText}>{activity.previous} in the previous 7 days</Text>
        <View style={styles.chart}>
          {activity.days.map((day, index) => {
            const date = new Date(day.start);
            const today = index === activity.days.length - 1;
            return <View style={styles.column} key={day.start} accessible
              accessibilityLabel={`${date.toLocaleDateString()}, ${day.count} new reports`}>
              <Text style={styles.dayCount}>{day.count}</Text>
              <View style={[styles.bar, { height: Math.round(64 * day.count / activity.peak) }, today && styles.today]} />
              <Text numberOfLines={1} style={styles.dayLabel}>{today ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short' })}</Text>
            </View>;
          })}
        </View>
        <Text style={styles.insightText}>{activity.resolved} resolved in the last 7 days</Text>
        <View style={[styles.insightRow, styles.divider]}>
          <Text style={styles.statLabel}>All-time resolution rate</Text>
          <Text style={styles.insightPercent}>{reports.length ? `${resolutionRate}%` : '—'}</Text>
        </View>
        <View style={styles.track}><View style={[styles.progress, { width: `${resolutionRate}%` }]} /></View>
      </View>

      <Text accessibilityRole="header" style={styles.sectionTitle}>Manage</Text>
      <Pressable accessibilityRole="button" style={styles.moduleCard} onPress={() => navigation.navigate('Promotions')}>
        <View style={styles.moduleIcon}><Feather name="tag" size={21} color={colors.primary} /></View>
        <View style={styles.moduleText}>
          <Text style={styles.moduleTitle}>Restaurants & offers</Text>
          <Text style={styles.moduleSubtitle}>Review partners, publish ads and issue coupons.</Text>
        </View>
        <Feather name="chevron-right" size={20} color={colors.textMuted} />
      </Pressable>
      <Pressable accessibilityRole="button" style={styles.moduleCard} onPress={() => navigation.navigate('AdminReports')}>
        <View style={styles.moduleIcon}><Feather name="shield" size={21} color={colors.primary} /></View>
        <View style={styles.moduleText}>
          <Text style={styles.moduleTitle}>Review reports</Text>
          <Text style={styles.moduleSubtitle}>Open the moderation queue.</Text>
        </View>
        <Feather name="chevron-right" size={20} color={colors.textMuted} />
      </Pressable>

      <Pressable accessibilityRole="button" style={styles.moduleCard} onPress={() => navigation.navigate('AdminAccounts')}>
        <View style={[styles.moduleIcon, styles.safetyIcon]}><Feather name="users" size={21} color={colors.success} /></View>
        <View style={styles.moduleText}>
          <Text style={styles.moduleTitle}>Account safety</Text>
          <Text style={styles.moduleSubtitle}>Manage suspended accounts.</Text>
        </View>
        <Feather name="chevron-right" size={20} color={colors.textMuted} />
      </Pressable>

      {__DEV__ && (
        <Pressable
          accessibilityRole="button"
          style={styles.moduleCard}
          onPress={() => navigation.navigate('AdminHashDemo')}
        >
          <View style={styles.moduleIcon}><Feather name="lock" size={21} color={colors.primary} /></View>
          <View style={styles.moduleText}>
            <Text style={styles.moduleTitle}>Password hash demo</Text>
            <Text style={styles.moduleSubtitle}>Show password hashes for sample accounts.</Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.textMuted} />
        </Pressable>
      )}

      <Button title="Log Out" variant="outline" onPress={handleLogout} loading={loggingOut} style={styles.logoutButton} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { paddingHorizontal: 18, width: '100%', maxWidth: 980, alignSelf: 'center' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  header: { backgroundColor: colors.navy, borderRadius: 21, padding: 20, marginBottom: 13 },
  title: { color: colors.card, fontSize: 34, letterSpacing: -1.2, fontWeight: '800', marginTop: 17 },
  subtitle: { color: colors.heroInk, fontSize: 14, lineHeight: 20, marginTop: 5 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 11 },
  statCard: { flex: 1, minWidth: 92, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 15, padding: 12 },
  pendingCard: { backgroundColor: colors.primarySoft, borderColor: '#BCC8FA' },
  insightCard: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 15, marginBottom: 16 },
  insightRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  insightValue: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 5 },
  insightText: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  insightPercent: { color: colors.primaryDark, fontSize: 19, fontWeight: '800' },
  total: { color: colors.text, fontSize: 30, fontWeight: '800', marginTop: 10 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', marginVertical: 14, minHeight: 108 },
  column: { flex: 1, alignItems: 'center', gap: 5 },
  bar: { width: '52%', maxWidth: 40, backgroundColor: '#8296F8', borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  today: { backgroundColor: colors.primary },
  dayCount: { color: colors.text, fontSize: 13, fontWeight: '700' },
  dayLabel: { color: colors.textMuted, fontSize: 11 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 13, paddingTop: 10 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.primarySoft, overflow: 'hidden', marginVertical: 7 },
  progress: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  statNumber: { color: colors.text, fontSize: 28, fontWeight: '800', marginTop: 5 },
  statLabel: { color: colors.textMuted, fontSize: 13, marginTop: 4, fontWeight: '600' },
  moduleCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, marginBottom: 16 },
  moduleIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  sectionTitle: { fontSize: 20, color: colors.text, fontWeight: '800', marginBottom: 9 },
  safetyIcon: { backgroundColor: colors.secondarySoft },
  moduleText: { flex: 1, marginLeft: 12 },
  moduleTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  moduleSubtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 3 },
  logoutButton: { alignSelf: 'flex-start', minWidth: 117 },
});
