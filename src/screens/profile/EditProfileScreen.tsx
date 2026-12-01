import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { updateUserProfile } from '../../services/userService';
import { TextField } from '../../components/TextField';
import { Tag } from '../../components/Tag';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import { FOOD_PREFERENCES, MEAL_TIMES } from '../../types';
import { NearbyRestaurants } from '../../components/NearbyRestaurants';
import { Ionicons } from '@expo/vector-icons';

export default function EditProfileScreen() {
  const { profile, firebaseUser, refreshProfile } = useAuth();
  const [foodPreferences, setFoodPreferences] = useState<string[]>(
    profile?.food_preferences ?? []
  );
  const [mealTimes, setMealTimes] = useState<string[]>(profile?.available_meal_times ?? []);
  const [diningLocation, setDiningLocation] = useState(profile?.dining_location ?? '');
  const [age, setAge] = useState(profile?.age ? String(profile.age) : '');
  const [gender, setGender] = useState(profile?.gender ?? '');
  const [course, setCourse] = useState(profile?.course ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);

  const toggle = (list: string[], setList: (v: string[]) => void, value: string) => {
    setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const fillDemoDetails = () => {
    setFoodPreferences(['Halal Food', 'Asian Food']);
    setMealTimes(['Lunch', 'Dinner']);
    setDiningLocation('MMU Food Court');
  };

  const handleSave = async () => {
    setSaveMessage('');
    setSaveFailed(false);
    if (!firebaseUser) { setSaveFailed(true); setSaveMessage('Please sign in again before saving.'); return; }
    const normalizedAge = age.trim();
    if (normalizedAge && (!/^\d+$/.test(normalizedAge) || Number(normalizedAge) < 16 || Number(normalizedAge) > 100)) {
      setSaveFailed(true); setSaveMessage('Enter an age between 16 and 100, or leave it blank.');
      return;
    }
    if (foodPreferences.length === 0 || mealTimes.length === 0 || !diningLocation.trim()) {
      setSaveFailed(true); setSaveMessage('Choose at least one food preference, one meal time, and a dining location.');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile(firebaseUser.uid, {
        food_preferences: foodPreferences,
        available_meal_times: mealTimes,
        dining_location: diningLocation.trim(),
        ...((normalizedAge || gender.trim() || course.trim() || bio.trim() || profile?.age != null || profile?.gender || profile?.course || profile?.bio) ? {
          age: normalizedAge ? Number(normalizedAge) : null,
          gender: gender.trim(),
          course: course.trim(),
          bio: bio.trim(),
        } : {}),
      });
      await refreshProfile();
      setSaveMessage('Profile saved successfully.');
    } catch (err: any) {
      setSaveFailed(true);
      setSaveMessage(err?.code === 'permission-denied' ? 'Could not save. The latest Firestore rules may need to be published.' : 'Could not save your profile. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.heroIcon}><Ionicons name="person-outline" size={25} color={colors.primary} /></View>
        <Text style={styles.heading}>Build your dining profile</Text>
        <Text style={styles.helper}>
          This helps Campus Food Buddy match you with students who share your meal times, food
          preferences and dining location.
        </Text>
        <View style={styles.demoCard}>
          <View style={styles.demoCopy}><Text style={styles.demoTitle}>Preparing a demo?</Text><Text style={styles.demoText}>Fill example preferences, times and location in one tap. Review them, then save when ready.</Text></View>
          <Button title="Fill Demo Details" variant="outline" onPress={fillDemoDetails} style={styles.demoButton} />
        </View>

        <View style={styles.selectionCard}>
          <Text style={styles.sectionTitle}>About you · Optional</Text>
          <Text style={styles.sectionHint}>These details are visible to other signed-in users. Leave any field blank if you prefer.</Text>
          <TextField label="Age" placeholder="e.g. 21" value={age} onChangeText={setAge} keyboardType="number-pad" maxLength={3} />
          <TextField label="Gender" placeholder="e.g. Male, Female, Non-binary" value={gender} onChangeText={setGender} maxLength={50} />
          <TextField label="Course / Faculty" placeholder="e.g. Bachelor of Computer Science" value={course} onChangeText={setCourse} maxLength={80} />
          <TextField label="About me" placeholder="Tell others a little about yourself" value={bio} onChangeText={setBio} multiline maxLength={300} />
        </View>

        <View style={styles.selectionCard}><Text style={styles.sectionTitle}>Food preferences</Text>
        <Text style={styles.sectionHint}>Choose one or more foods you enjoy.</Text><View style={styles.tagRow}>
          {FOOD_PREFERENCES.map((p) => (
            <Tag
              key={p}
              label={p}
              selected={foodPreferences.includes(p)}
              onPress={() => toggle(foodPreferences, setFoodPreferences, p)}
            />
          ))}
        </View></View>

        <View style={styles.selectionCard}><Text style={styles.sectionTitle}>Available meal times</Text>
        <Text style={styles.sectionHint}>When are you usually free to eat?</Text><View style={styles.tagRow}>
          {MEAL_TIMES.map((t) => (
            <Tag
              key={t}
              label={t}
              selected={mealTimes.includes(t)}
              onPress={() => toggle(mealTimes, setMealTimes, t)}
            />
          ))}
        </View></View>

        <View style={styles.selectionCard}><Text style={styles.sectionTitle}>Preferred dining location</Text>
        <Text style={styles.sectionHint}>A spot that works well for you.</Text><TextField
          label=""
          placeholder="e.g. FIST Cafeteria, MMU Food Court"
          value={diningLocation}
          onChangeText={setDiningLocation}
          maxLength={100}
        /><Text style={styles.characterCount}>{diningLocation.length}/100</Text><NearbyRestaurants onSelect={(name) => { setDiningLocation(name.slice(0, 100)); setSaveFailed(false); setSaveMessage('Restaurant selected. Tap Save Profile to save it.'); }} /></View>

        {saveMessage ? <Text accessibilityRole="alert" style={[styles.saveMessage, saveFailed && styles.saveError]}>{saveMessage}</Text> : null}
        <Button title="Save Profile" onPress={handleSave} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { padding: 20, paddingBottom: 112 },
  heroIcon: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  heading: { fontSize: 30, fontWeight: '700', color: colors.text },
  helper: { fontSize: 13, lineHeight: 19, color: colors.textMuted, marginTop: 7, marginBottom: 20 },
  demoCard: { backgroundColor: colors.primarySoft, borderRadius: 16, borderWidth: 1, borderColor: '#C8E1FF', padding: 14, marginBottom: 12 },
  demoCopy: { marginBottom: 10 },
  demoTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  demoText: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  demoButton: { paddingVertical: 10 },
  selectionCard: { backgroundColor: colors.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 4 },
  sectionHint: { fontSize: 12, color: colors.textMuted, marginBottom: 12 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap' },
  characterCount: { color: colors.textMuted, fontSize: 10, textAlign: 'right', marginTop: -12 },
  saveMessage: { color: colors.primary, marginBottom: 12, fontSize: 13, lineHeight: 19 },
  saveError: { color: colors.danger },
});

