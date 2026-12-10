import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { updateUserProfile } from '../../services/userService';
import { Avatar } from '../../components/Avatar';
import { TextField } from '../../components/TextField';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { colors } from '../../theme/colors';
import { FOOD_PREFERENCES, MEAL_TIMES, formatMealTime } from '../../types';
import { NearbyRestaurants } from '../../components/NearbyRestaurants';
import type { ProfileStackParamList } from '../../navigation/MainTabs';

const NO_PREFERENCE = 'No Specific Preference';

export default function EditProfileScreen({ route, navigation }: NativeStackScreenProps<ProfileStackParamList, 'EditProfile'>) {
  const { profile, firebaseUser, refreshProfile } = useAuth();
  const wide = useWindowDimensions().width >= 850;
  const [showSpot, setShowSpot] = useState(false);
  const [foodPreferences, setFoodPreferences] = useState<string[]>(
    () => {
      const saved = profile?.food_preferences ?? [];
      return saved.length > 1 ? saved.filter(food => food !== NO_PREFERENCE) : saved;
    }
  );
  const [mealTimes, setMealTimes] = useState<string[]>(profile?.available_meal_times ?? []);
  const [diningLocation, setDiningLocation] = useState(profile?.dining_location ?? '');
  const [age, setAge] = useState(profile?.age ? String(profile.age) : '');
  const [gender, setGender] = useState(profile?.gender ?? '');
  const [course, setCourse] = useState(profile?.course ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [spotPicked, setSpotPicked] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const selectedRestaurant = route.params?.selectedRestaurant;

  const chooseRestaurant = useCallback((name: string) => {
    setShowSpot(true);
    setDiningLocation(name.trim().slice(0, 100));
    setSaveFailed(false);
    setSaveMessage('');
    setSpotPicked(true);
  }, []);

  useEffect(() => {
    if (!selectedRestaurant) return;
    chooseRestaurant(selectedRestaurant);
    navigation.setParams({ selectedRestaurant: undefined });
  }, [chooseRestaurant, navigation, selectedRestaurant]);

  const toggle = (list: string[], setList: (v: string[]) => void, value: string) => {
    setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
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
    if (foodPreferences.length === 0 || mealTimes.length === 0) {
      setSaveFailed(true); setSaveMessage('Choose at least one food preference and one meal time.');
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
      setSpotPicked(false);
      setSaveMessage('Profile saved');
    } catch (err: any) {
      setSaveFailed(true);
      setSaveMessage(err?.code === 'permission-denied' ? 'Could not save. The latest Firestore rules may need to be published.' : 'Could not save your profile. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {profile ? <View style={styles.identity}>
          <Avatar name={profile.display_name} uri={profile.profile_photo_url} size={46} />
          <View style={styles.identityText}><Text style={styles.name}>{profile.display_name}</Text></View>
        </View> : null}
        <View style={[styles.columns, wide && styles.columnsWide]}>
          <View style={[styles.panel, wide && styles.panelWide]}>
            <Text accessibilityRole="header" style={styles.panelTitle}>Dining preferences</Text>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldTitle}>When can you eat?</Text>
              <View style={styles.options}>
                {MEAL_TIMES.map(time => <Choice key={time} label={formatMealTime(time)}
                  selected={mealTimes.includes(time)} onPress={() => toggle(mealTimes, setMealTimes, time)} />)}
              </View>
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldTitle}>What do you like to eat?</Text>
              <View style={styles.options}>
                {FOOD_PREFERENCES.map(food => <Choice key={food} label={food === NO_PREFERENCE ? 'No preference' : food}
                  selected={foodPreferences.includes(food)} onPress={() => setFoodPreferences(current => current.includes(food)
                    ? current.filter(value => value !== food)
                    : food === NO_PREFERENCE ? [food] : [...current.filter(value => value !== NO_PREFERENCE), food])} />)}
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Usual dining spot" accessibilityState={{ expanded: showSpot }} onPress={() => setShowSpot(value => !value)} style={styles.spotRow}>
              <Ionicons name="location-outline" size={19} color={colors.textMuted} />
              <View style={styles.spotText}>
                <Text style={styles.spotTitle}>Usual dining spot</Text>
                <Text style={styles.hint} numberOfLines={1}>{diningLocation.trim() || 'Optional'}</Text>
              </View>
              <Ionicons name={showSpot ? 'chevron-up' : 'chevron-down'} size={17} color={colors.textMuted} />
            </Pressable>
            {showSpot ? <View style={styles.locationFields}>
              <Text style={styles.spotHint}>For matching only. Choose the restaurant for a meetup in chat.</Text>
              <TextField label="Spot name" accessibilityLabel="Spot name" placeholder="e.g. MMU Food Court" value={diningLocation} onChangeText={setDiningLocation} maxLength={100} />
              {diningLocation ? <Pressable accessibilityRole="button" onPress={() => setDiningLocation('')} style={styles.removeSpot}><Text style={styles.link}>Remove spot</Text></Pressable> : null}
              <NearbyRestaurants onSelect={chooseRestaurant} />
            </View> : null}
          </View>
          <View style={[styles.panel, wide && styles.panelWide]}>
            <Text accessibilityRole="header" style={styles.panelTitle}>About you</Text>
            <Text style={styles.hint}>Optional · visible to signed-in students.</Text>
            <View style={styles.personalFields}>
              <View style={styles.fieldRow}>
                <View style={styles.shortField}><TextField label="Age" placeholder="e.g. 21" value={age} onChangeText={setAge} keyboardType="number-pad" maxLength={3} style={styles.fitInput} /></View>
                <View style={styles.growField}><TextField label="Gender" placeholder="Optional" value={gender} onChangeText={setGender} maxLength={50} style={styles.fitInput} /></View>
              </View>
              <TextField label="Course / faculty" placeholder="e.g. Computer Science" value={course} onChangeText={setCourse} maxLength={80} />
              <TextField label="Bio" placeholder="Tell other students a little about you" value={bio} onChangeText={setBio} multiline maxLength={300} style={styles.bio} />
            </View>
          </View>
        </View>
      </ScrollView>
      <View style={styles.footer}><View style={[styles.footerInner, wide && styles.footerWide]}>
        {saveMessage || spotPicked ? <Notice message={saveMessage || 'Restaurant selected · Save to keep it'} tone={saveFailed ? 'error' : spotPicked ? 'info' : 'success'} style={wide ? styles.saveMessageWide : styles.saveMessage} /> : null}
        <Button title="Save changes" onPress={handleSave} loading={saving} style={wide ? styles.saveWide : undefined} />
      </View></View>
    </KeyboardAvoidingView>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={onPress}
    style={({ pressed }) => [styles.choice, selected && styles.choiceSelected, pressed && styles.pressed]}>
    <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={selected ? colors.primary : colors.textMuted} />
    <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 22, width: '100%', maxWidth: 1030, alignSelf: 'center' },
  identity: { flexDirection: 'row', gap: 11, alignItems: 'center', marginBottom: 14, padding: 13, backgroundColor: colors.primarySoft, borderRadius: 16 },
  identityText: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: 19, fontWeight: '800', marginBottom: 2 },
  columns: { gap: 15 },
  columnsWide: { flexDirection: 'row', alignItems: 'flex-start' },
  panel: { minWidth: 0, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 17 },
  panelWide: { flex: 1 },
  panelTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.45, color: colors.text },
  hint: { fontSize: 13, lineHeight: 19, color: colors.textMuted, marginTop: 3 },
  fieldGroup: { marginTop: 19 },
  fieldTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  choice: { minHeight: 43, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  choiceSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  choiceText: { color: colors.text, fontSize: 13 },
  choiceTextSelected: { color: colors.primaryDark, fontWeight: '600' },
  pressed: { opacity: 0.65 },
  spotRow: { minHeight: 54, flexDirection: 'row', gap: 8, alignItems: 'center', borderTopWidth: 1, borderColor: colors.border, marginTop: 19, paddingTop: 10 },
  spotText: { flex: 1, minWidth: 0 },
  spotTitle: { color: colors.text, fontWeight: '600', fontSize: 14 },
  spotHint: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginBottom: 10 },
  locationFields: { paddingTop: 10 },
  removeSpot: { alignSelf: 'flex-start', minHeight: 38, justifyContent: 'center' },
  link: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  personalFields: { marginTop: 17 },
  fieldRow: { flexDirection: 'row', gap: 10 },
  shortField: { flex: 1, minWidth: 0 },
  growField: { flex: 2, minWidth: 0 },
  fitInput: { minWidth: 0 },
  bio: { minHeight: 72, textAlignVertical: 'top' },
  footer: { backgroundColor: colors.card, borderTopWidth: 1, borderColor: colors.border },
  footerInner: { paddingVertical: 9, paddingHorizontal: 18, width: '100%', maxWidth: 1030, alignSelf: 'center' },
  footerWide: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 15 },
  saveWide: { minWidth: 155, paddingHorizontal: 18 },
  saveMessage: { marginBottom: 6 },
  saveMessageWide: { flex: 1 },
});


