import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { firestore } from '../config/firebase';
import { rateMealBuddy, type MealResult } from '../services/diningService';
import { colors } from '../theme/colors';
import { Button } from './Button';

export function RateMeal({ meal, uid, buddyName }: { meal: MealResult; uid: string; buddyName: string }) {
  const [selected, setSelected] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(0);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const previous = meal.scores[uid] ?? saved;
  if (previous) return <Text style={styles.done}>Rated {previous}/5</Text>;

  async function submit() {
    if (!selected || busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await rateMealBuddy(firestore, meal.id, uid, selected);
      setSaved(selected);
    } catch { setError('Could not save your rating. Please try again.'); }
    finally { busy.current = false; setSaving(false); }
  }

  return <View style={styles.panel}>
    <Text style={styles.title}>Rate {buddyName}</Text>
    <View style={styles.stars} accessibilityLabel="Choose a rating">
      {[1, 2, 3, 4, 5].map(stars => <Pressable key={stars} style={styles.star} accessibilityRole="radio"
        accessibilityLabel={`${stars} ${stars === 1 ? 'star' : 'stars'}`} accessibilityState={{ checked: stars === selected, disabled: saving }}
        onPress={() => setSelected(stars)} disabled={saving}>
        <Ionicons name={stars <= selected ? 'star' : 'star-outline'} size={25} color={stars <= selected ? colors.warning : colors.textMuted} />
      </Pressable>)}
    </View>
    <Button title="Submit rating" variant="outline" onPress={submit} disabled={!selected} loading={saving} style={styles.button} />
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  panel: { alignItems: 'flex-start', gap: 5 },
  title: { fontSize: 14, fontWeight: '700', color: colors.text },
  stars: { flexDirection: 'row', flexWrap: 'wrap' },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  button: { minHeight: 44, paddingVertical: 8 },
  error: { fontSize: 13, color: colors.danger },
  done: { fontSize: 13, fontWeight: '700', color: colors.success },
});
