import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getPosition } from '../../services/currentPosition';
import { approximateArea, areaLifetime, isCurrentArea, radii,
  type DiscoveryArea, type Radius, type TimedArea } from '../../services/matchService';
import { colors } from '../../theme/colors';
import { people, ink, rule, serif } from '../../theme/people';

export type AreaProps = {
  area?: TimedArea;
  onChangeArea: (next: DiscoveryArea | null) => Promise<void>;
};

export function AreaPicker({ area, onChangeArea, radius, onRadius, prompt = false }: AreaProps & {
  prompt?: boolean; radius: Radius; onRadius: (next: Radius) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const located = isCurrentArea(area);

  async function choose(choice: 'gps' | null) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    let locating = choice === 'gps';
    try {
      if (choice === 'gps') {
        const { latitude, longitude } = await getPosition(500);
        locating = false;
        await onChangeArea(approximateArea(latitude, longitude));
      } else {
        await onChangeArea(null);
      }
    } catch {
      setError(locating ? 'Check location access and try again.'
        : 'Couldn’t save your area. Check your connection and try again.');
    } finally {
      setBusy(false);
      saving.current = false;
    }
  }

  const failure = error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null;
  const privacy = 'Other members can see your approximate area for 24 hours. Your exact location stays on this device.';
  if (prompt) {
    return <View style={styles.prompt}>
      <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.orbit}>
        <View style={styles.ring}>
          <Ionicons name="location" size={32} color={colors.primary} />
        </View>
        <View style={styles.point} />
        <View style={[styles.point, styles.faint]} />
      </View>
      <Text accessibilityRole="header" style={styles.headline}>Find nearby buddies</Text>
      <Text style={[styles.hint, styles.explanation]}>{privacy}</Text>
      <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ busy }}
        onPress={() => void choose('gps')} style={({ pressed }) => [styles.start, pressed && people.pressed]}>
        {busy ? <ActivityIndicator size="small" color={colors.card} /> :
          <Ionicons name="navigate" size={17} color={colors.card} />}
        <Text style={styles.action}>{busy ? 'Locating...' : 'Use my location'}</Text>
      </Pressable>
      {failure}
    </View>;
  }

  return <View>
    <Text style={styles.title}>Location</Text>
    <Text style={styles.hint}>{!located ? privacy : 'campus' in area
      ? 'Your saved area is shared until you remove it. Updating replaces it for 24 hours.'
      : 'Approximate area shared until ' + new Date(area.updatedAt + areaLifetime).toLocaleString(undefined,
        { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</Text>
    <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ busy }} onPress={() => void choose('gps')}
      style={({ pressed }) => [styles.row, pressed && people.pressed]}>
      {busy ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="navigate-outline" size={19} color={colors.primary} />}
      <Text style={styles.label}>{located ? 'Update my location' : 'Use my location'}</Text>
    </Pressable>
    {located ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void choose(null)}
      style={({ pressed }) => [styles.row, pressed && people.pressed]}>
      <Ionicons name="pause-circle-outline" size={19} color={colors.textMuted} />
      <Text style={styles.label}>Remove area and pause matching</Text>
    </Pressable> : null}
    {failure}
    <Text style={styles.title}>Distance</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="Distance" style={styles.radii}>
      {radii.map(km => <Pressable accessibilityRole="radio" key={km} aria-checked={radius === km}
        onPress={() => onRadius(km)} style={({ pressed }) => [styles.radius, km === radius && styles.active, pressed && people.pressed]}>
        <Text style={[styles.km, radius === km && styles.selected]}>{km} km</Text>
      </Pressable>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  prompt: { alignSelf: 'center', width: '100%', alignItems: 'center', paddingVertical: 20 },
  orbit: { width: 112, height: 112, borderRadius: 56, borderWidth: 1, borderColor: '#DEE2F4',
    alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  ring: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center' },
  point: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, top: 12, right: 12 },
  faint: { top: 90, right: 91, backgroundColor: '#9BA9EF' },
  headline: { fontFamily: serif, fontSize: 28, color: ink, letterSpacing: -0.6, textAlign: 'center' },
  explanation: { maxWidth: 292, textAlign: 'center', marginTop: 10, lineHeight: 21 },
  start: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: ink,
    borderRadius: 26, minHeight: 48, paddingVertical: 12, paddingHorizontal: 23, marginTop: 26 },
  action: { color: colors.card, fontWeight: '600', fontSize: 15, flexShrink: 1 },
  error: { color: colors.danger, marginTop: 12, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  title: { marginTop: 16, marginBottom: 10, color: ink, fontSize: 17, fontWeight: '600', flexShrink: 1 },
  hint: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginBottom: 5 },
  row: { flexDirection: 'row', minHeight: 50, alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: rule },
  label: { color: ink, fontSize: 16, flex: 1 },
  radii: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  radius: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: 14, backgroundColor: rule },
  active: { backgroundColor: ink },
  km: { fontWeight: '500', fontSize: 14, color: ink },
  selected: { color: colors.card },
});
