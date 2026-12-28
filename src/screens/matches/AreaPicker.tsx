import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getPosition } from '../../services/currentPosition';
import { approximateArea, areaLifetime, campuses, isCurrentArea, radii,
  type Campus, type DiscoveryArea, type Radius, type TimedArea } from '../../services/matchService';
import { colors } from '../../theme/colors';
import { people, ink, rule } from '../../theme/people';

export type AreaProps = {
  area?: TimedArea;
  onChangeArea: (next: DiscoveryArea | null) => Promise<void>;
};

export function AreaPicker({ area, onChangeArea, radius, onRadius }: AreaProps & {
  radius: Radius; onRadius: (next: Radius) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const selected = area && 'campus' in area ? area.campus : undefined;
  const located = isCurrentArea(area) && !selected;

  async function choose(choice: Campus | 'gps' | null) {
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
        await onChangeArea(choice ? { campus: choice } : null);
      }
    } catch {
      setError(locating ? 'Location unavailable. Choose a campus or check location access.'
        : 'Couldn’t save your area. Check your connection and try again.');
    } finally {
      setBusy(false);
      saving.current = false;
    }
  }

  return <View>
    <View style={styles.heading}>
      <Text style={styles.title}>Where do you want to eat?</Text>
      {busy ? <ActivityIndicator color={colors.primary} /> : null}
    </View>
    <Text style={styles.hint}>Share a campus until you remove it, or your approximate area for 24 hours. Other members can see this area. Your exact position stays on your device.</Text>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void choose('gps')}
      style={({ pressed }) => [styles.row, pressed && people.pressed]}>
      <Ionicons name="navigate-outline" size={19} color={colors.primary} />
      <Text style={styles.label}>{located ? 'Update my location' : 'Use current location'}</Text>
    </Pressable>
    {located ? <Text style={styles.hint}>Area expires {new Date(area.updatedAt + areaLifetime).toLocaleString(undefined,
      { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</Text> : null}
    {(Object.keys(campuses) as Campus[]).map(key => <Pressable key={key} accessibilityRole="radio"
      accessibilityState={{ checked: selected === key }} disabled={busy} onPress={() => void choose(key)}
      style={({ pressed }) => [styles.row, pressed && people.pressed]}>
      <Text style={styles.label}>{campuses[key].name}</Text>
      <Ionicons name={selected === key ? 'checkmark-circle' : 'ellipse-outline'} size={22}
        color={selected === key ? colors.primary : colors.textMuted} />
    </Pressable>)}
    {area ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void choose(null)}
      style={({ pressed }) => [styles.row, pressed && people.pressed]}>
      <Text style={styles.hint}>Remove area and pause matching</Text>
    </Pressable> : null}
    {error ? <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.danger }]}>{error}</Text> : null}
    <View style={styles.heading}><Text style={styles.title}>Distance</Text></View>
    <View style={styles.radii}>
      {radii.map(km => <Pressable accessibilityRole="radio" key={km} accessibilityState={{ checked: radius === km }}
        onPress={() => onRadius(km)} style={({ pressed }) => [styles.radius, km === radius && styles.active, pressed && people.pressed]}>
        <Text style={[styles.km, radius === km && styles.selected]}>{km} km</Text>
      </Pressable>)}
    </View>
    <Text style={styles.hint}>Distances are estimated from area or campus centres.</Text>
  </View>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, marginBottom: 10 },
  title: { color: ink, fontSize: 17, fontWeight: '600', flexShrink: 1 },
  hint: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginBottom: 5 },
  row: { flexDirection: 'row', minHeight: 50, alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: rule },
  label: { color: ink, fontSize: 16, flex: 1 },
  radii: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  radius: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: 14, backgroundColor: rule },
  active: { backgroundColor: ink },
  km: { fontWeight: '500', fontSize: 14, color: ink },
  selected: { color: colors.card },
});
