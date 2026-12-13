import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useProfilePhoto } from '../../components/ProfilePhoto';
import { colors } from '../../theme/colors';

const tablecloths = [
  { cloth: '#FFB992', ink: '#A3391D', rim: '#FFE1CC' },
  { cloth: '#90D9C1', ink: '#005C50', rim: '#D3F2E6' },
  { cloth: '#AFBEFF', ink: '#3344A4', rim: '#E0E6FF' },
  { cloth: '#FFD57A', ink: '#85400F', rim: '#FFF0C7' },
];

// The same place setting fills the photo area while loading and for students without a photo.
function PlaceSetting({ name, height }: { name: string; height: number }) {
  const letters = Array.from(name.trim());
  const seed = letters.reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  const { cloth, rim, ink } = tablecloths[seed % tablecloths.length];
  const size = Math.round(height * 0.59);
  const stripes = Array.from({ length: 10 }, (_, i) => i);
  return <View style={[styles.table, { backgroundColor: cloth }]}>
    {stripes.map(i => <View key={i} style={[styles.stripe, { left: `${i * 10}%`, width: '5%', height: '100%' }]} />)}
    {stripes.map(i => <View key={i} style={[styles.stripe, { top: `${i * 10}%`, height: '5%', width: '100%' }]} />)}
    <View style={[styles.setting, { gap: size * 0.13, marginTop: height * 0.09 }]}>
      <View style={[styles.utensil, { height: size * 0.7 }]}>
        <View style={styles.fork}>
          {[0, 1, 2].map(i => <View key={i} style={[styles.tine, { backgroundColor: ink }]} />)}
        </View>
        <View style={[styles.neck, { backgroundColor: ink }]} />
        <View style={[styles.handle, { backgroundColor: ink }]} />
      </View>
      <View style={[styles.plate, { height: size, width: size, borderRadius: size / 2 }]}>
        <View style={[styles.rim, { borderColor: rim, borderRadius: size / 2 }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: ink, fontWeight: '900', fontSize: size * 0.42 }}>
            {letters[0]?.toUpperCase() || '?'}
          </Text>
        </View>
      </View>
      <View style={[styles.utensil, { height: size * 0.7 }]}>
        <View style={[styles.blade, { backgroundColor: ink }]} />
        <View style={[styles.handle, { backgroundColor: ink }]} />
      </View>
    </View>
    <View style={styles.cup}>
      <View style={styles.ear} />
      <View style={styles.coffee}><View style={styles.glint} /></View>
    </View>
  </View>;
}

export function BuddyCover({ uid, name, height, score }: {
  uid: string; name: string; height: number; score: number;
}) {
  const photo = useProfilePhoto(uid);
  const [failed, setFailed] = useState<string | null>(null);
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants" style={[styles.cover, { height }]}>
    {photo && photo !== failed ?
      <Image source={{ uri: photo }} resizeMode="cover" style={styles.image} onError={() => setFailed(photo)} /> :
      <PlaceSetting name={name} height={height} />}
    <View style={styles.match}>
      <Ionicons name="sparkles" color="#C4411A" size={15} />
      <Text style={styles.score}>{score}% match</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  cover: { width: '100%', overflow: 'hidden', backgroundColor: '#F5E8DD' },
  image: { width: '100%', height: '100%' },
  match: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', gap: 5, alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, backgroundColor: '#FFFEFA' },
  score: { color: colors.text, fontSize: 13, fontWeight: '800' },
  table: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stripe: { position: 'absolute', backgroundColor: '#FFFFFF40' },
  setting: { flexDirection: 'row', alignItems: 'center', transform: [{ rotate: '-7deg' }] },
  plate: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFEFA',
    shadowColor: '#582C19', shadowOffset: { width: 1, height: 5 }, shadowOpacity: 0.17, shadowRadius: 5, elevation: 4 },
  rim: { height: '80%', width: '80%', borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  utensil: { alignItems: 'center', width: 16 },
  fork: { flexDirection: 'row', gap: 3, height: '24%' },
  tine: { width: 3, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  neck: { width: 15, height: '10%', borderBottomLeftRadius: 8, borderBottomRightRadius: 8 },
  handle: { width: 6, flex: 1, marginTop: -1, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  blade: { width: 11, height: '48%', marginLeft: -5, borderTopLeftRadius: 11, borderBottomLeftRadius: 3 },
  cup: { position: 'absolute', top: '9%', right: '8%', transform: [{ rotate: '23deg' }] },
  ear: { position: 'absolute', right: -8, top: 11, width: 12, height: 14, borderWidth: 4, borderRadius: 7, borderColor: colors.card },
  coffee: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#804729', borderWidth: 4, borderColor: colors.card },
  glint: { width: 13, height: 13, borderRadius: 7, borderTopColor: '#DF9F6A', borderTopWidth: 3, margin: 4,
    transform: [{ rotate: '-40deg' }] },
});
