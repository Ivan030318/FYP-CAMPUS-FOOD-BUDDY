import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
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
  const [suspensionCount, setSuspensionCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    return subscribeToReports(
      (items) => {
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
  const recentReports = useMemo(() => {
    const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
    return reports.filter((report) => report.submitted_at >= sevenDaysAgo).length;
  }, [reports]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  if (loading) return <View style={styles.centered}><ActivityIndicator color={colors.primary} size="large" /></View>;
  if (loadError) return <LoadError title="Could not load admin data" onRetry={() => setRetryKey((key) => key + 1)} />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.container, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 28 }]}>
      <View style={styles.header}>
        <CampusBrand reversed />
        <Text accessibilityRole="header" style={styles.title}>Admin Console</Text>
        <Text style={styles.subtitle}>Reports and account safety</Text>
      </View>

      <View style={styles.statsRow}>
        <View style={[styles.statCard, styles.pendingCard]}>
          <Feather name="inbox" size={17} color={colors.primary} />
          <Text style={styles.statNumber}>{pendingCount}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
        <View style={styles.statCard}>
          <Feather name="check-circle" size={17} color={colors.success} />
          <Text style={styles.statNumber}>{resolvedCount}</Text>
          <Text style={styles.statLabel}>Resolved</Text>
        </View>
        <View style={styles.statCard}>
          <Feather name="user-x" size={17} color={colors.textMuted} />
          <Text style={styles.statNumber}>{suspensionCount}</Text>
          <Text style={styles.statLabel}>Suspended</Text>
        </View>
      </View>

      <View style={styles.insightCard}>
        <View style={styles.insightRow}>
          <Text style={styles.insightValue}>Resolution rate</Text><Text style={styles.insightPercent}>{resolutionRate}%</Text>
        </View>
        <View style={styles.track}><View style={[styles.progress, { width: `${resolutionRate}%` }]} /></View>
        <Text style={styles.insightText}>{recentReports} report{recentReports === 1 ? '' : 's'} in the last 7 days</Text>
      </View>

      <Text accessibilityRole="header" style={styles.sectionTitle}>Manage</Text>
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
  statCard: { flex: 1, minWidth: 88, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 15, padding: 12 },
  pendingCard: { backgroundColor: colors.primarySoft, borderColor: '#BCC8FA' },
  insightCard: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 15, marginBottom: 16 },
  insightRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  insightValue: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 5 },
  insightText: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  insightPercent: { color: colors.primaryDark, fontSize: 19, fontWeight: '800' },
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
