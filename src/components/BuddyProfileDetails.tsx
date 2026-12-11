import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { formatMealTime, type PublicUserProfile } from '../types';
import { ProfileAvatar } from './ProfilePhoto';
import { DiningBadges } from './DiningBadges';
import { Tag } from './Tag';

export function BuddyProfileDetails({ profile, children }: { profile: PublicUserProfile; children?: React.ReactNode }) {
  const meta = [profile.course, profile.gender].filter(Boolean).join(' · ');
  return <>
    <View style={styles.header}>
      <ProfileAvatar uid={profile.user_id} name={profile.display_name} size={76} />
      <View style={styles.identity}>
        <Text accessibilityRole="header" style={styles.name}>{profile.display_name}{profile.age ? `, ${profile.age}` : ''}</Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      </View>
    </View>
    <View style={styles.stats}><DiningBadges uid={profile.user_id} /></View>
    {profile.bio?.trim() ? <Text style={styles.bio}>{profile.bio}</Text> : null}
    {children}
    <PreferenceSection title="Food preferences" items={profile.food_preferences ?? []} />
    <PreferenceSection title="Available meal times" items={profile.available_meal_times?.map(formatMealTime) ?? []} />
    {profile.dining_location?.trim() ? <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Usual dining spot</Text>
      <Text style={styles.value}>{profile.dining_location}</Text>
    </View> : null}
  </>;
}

function PreferenceSection({ title, items }: { title: string; items: string[] }) {
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
    <View style={styles.tagRow}>
      {items.length ? [...new Set(items)].map(value => <Tag key={value} label={value} />) : <Text style={styles.value}>Not set</Text>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 15, padding: 15, borderRadius: 16, backgroundColor: colors.primarySoft },
  identity: { flex: 1 },
  stats: { marginTop: 12, paddingHorizontal: 4 },
  name: { fontSize: 27, fontWeight: '800', letterSpacing: -0.7, color: colors.text },
  meta: { fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 4 },
  bio: { fontSize: 15, lineHeight: 22, color: colors.text, marginTop: 13 },
  section: { paddingHorizontal: 4, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 4 },
  heading: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 10 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap' },
  value: { fontSize: 15, color: colors.text },
});
