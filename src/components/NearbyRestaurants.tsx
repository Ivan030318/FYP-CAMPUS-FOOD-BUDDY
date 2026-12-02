import React, { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { colors } from '../theme/colors';
import { Button } from './Button';
import { NearbyMap } from './NearbyMap';

type Place = { id: string; name: string; latitude: number; longitude: number; distance: number };
type OsmElement = { id: number; type: string; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: { name?: string } };

const SEARCH_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

export async function fetchNearbyPlaces(latitude: number, longitude: number): Promise<Place[]> {
  const query = `[out:json][timeout:8];nwr(around:2000,${latitude},${longitude})[amenity~"^(restaurant|cafe|fast_food|food_court)$"][name];out center 100;`;
  for (const endpoint of SEARCH_SERVERS) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: `data=${encodeURIComponent(query)}`, signal: controller.signal });
      if (!response.ok) continue;
      const data = await response.json() as { elements?: OsmElement[]; remark?: string };
      if (!Array.isArray(data.elements) || data.remark) continue;
      return data.elements.flatMap((item): Place[] => {
        const lat = item.lat ?? item.center?.lat;
        const lon = item.lon ?? item.center?.lon;
        const name = item.tags?.name?.trim();
        if (!name || typeof lat !== 'number' || typeof lon !== 'number') return [];
        return [{ id: `${item.type}/${item.id}`, name, latitude: lat, longitude: lon, distance: distanceInMeters(latitude, longitude, lat, lon) }];
      }).sort((a, b) => a.distance - b.distance);
    } catch {
      // Try another public server when a server is unavailable or times out.
    } finally { clearTimeout(timeout); }
  }
  throw new Error('Restaurant search is temporarily unavailable. Check your internet connection and try again, or enter the restaurant name manually.');
}

function distanceInMeters(a: number, b: number, c: number, d: number): number {
  const radians = Math.PI / 180;
  const lat = (c - a) * radians;
  const lon = (d - b) * radians;
  const h = Math.sin(lat / 2) ** 2 + Math.cos(a * radians) * Math.cos(c * radians) * Math.sin(lon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function NearbyRestaurants({ onSelect, buttonTitle = 'Find nearby restaurants' }: { onSelect: (name: string, place: Place) => void; buttonTitle?: string }) {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [position, setPosition] = useState<{ latitude: number; longitude: number } | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [query, setQuery] = useState('');
  const [showMap, setShowMap] = useState(false);
  const { width } = useWindowDimensions();
  const wide = width >= 880;
  const visiblePlaces = places.filter(place => place.name.toLowerCase().includes(query.trim().toLowerCase()));
  const requestId = useRef(0);

  const search = async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error('Location permission is needed to find nearby restaurants. You can still enter a location manually.');
      const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = location.coords;
      if (id !== requestId.current) return;
      setPosition({ latitude, longitude });
      const results = await fetchNearbyPlaces(latitude, longitude);
      if (id === requestId.current) setPlaces(results);
    } catch (err: any) {
      if (id === requestId.current) setError(err?.name === 'AbortError' ? 'The search timed out. Please try again.' : err?.message ?? 'Could not find restaurants. Please try again.');
    } finally { if (id === requestId.current) setLoading(false); }
  };

  const close = () => { requestId.current += 1; setVisible(false); setLoading(false); };
  const open = () => { setVisible(true); setPlaces([]); setPosition(null); setError(''); setQuery(''); setShowMap(false); };
  const selectPlace = (id: string) => {
    const place = places.find((item) => item.id === id);
    if (place) { onSelect(place.name, place); close(); }
  };

  return <>
    <Button title={buttonTitle} variant="outline" onPress={open} style={styles.openButton} />
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerText}><Text accessibilityRole="header" style={styles.title}>Nearby restaurants</Text><Text style={styles.subtitle}>Within 2 km of you</Text></View>
          <Pressable onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close nearby restaurants"><Ionicons name="close" size={23} color={colors.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {!position && !loading && !error ? <View style={styles.notice}><Text style={styles.empty}>Your location is used to find nearby places and is sent to the map and restaurant search services.</Text><Button title="Use my location" onPress={() => { void search(); }} style={styles.retry} /></View> : null}
          {loading ? <View style={styles.notice}><ActivityIndicator color={colors.primary} /><Text style={styles.subtitle}>Finding nearby places…</Text></View> : null}
          {error ? <View style={styles.notice}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Button title="Try again" variant="outline" onPress={() => { void search(); }} style={styles.retry} /></View> : null}
          {!loading && !error && position ? <>
            <View style={styles.toolbar}>
              <View style={styles.searchField}><Ionicons name="search-outline" size={18} color={colors.textMuted} /><TextInput accessibilityLabel="Filter restaurants by name" placeholder="Filter by name" placeholderTextColor={colors.textMuted} value={query} onChangeText={setQuery} style={styles.searchText} /></View>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: showMap }} onPress={() => setShowMap(value => !value)} style={styles.mapToggle}>
                <Ionicons name={showMap ? 'list-outline' : 'map-outline'} size={18} color={colors.primary} /><Text style={styles.select}>{showMap ? 'List only' : 'Map'}</Text>
              </Pressable>
            </View>
            <View style={[styles.results, showMap && wide && styles.split]}>
              {showMap ? <View style={[styles.pane, wide && styles.mapPaneWide]}><NearbyMap latitude={position.latitude} longitude={position.longitude} places={visiblePlaces} onSelect={selectPlace} /></View> : null}
              <View style={[styles.pane, wide && showMap && styles.listPaneWide]}>
                <Text style={styles.listHeading}>{visiblePlaces.length} {visiblePlaces.length === 1 ? 'place' : 'places'} · nearest first</Text>
                {!visiblePlaces.length ? <Text style={styles.empty}>{places.length ? 'No restaurants match that name.' : 'No named restaurants were found within 2 km.'}</Text> : null}
                {visiblePlaces.map(place => <Pressable key={place.id} style={({ pressed }) => [styles.place, pressed && styles.pressed]} onPress={() => selectPlace(place.id)} accessibilityRole="button" accessibilityLabel={`Select ${place.name}`}>
                  <View style={styles.placeIcon}><Ionicons name="restaurant-outline" size={17} color={colors.primary} /></View>
                  <View style={styles.placeText}><Text style={styles.name}>{place.name}</Text><Text style={styles.distance}>{place.distance < 1000 ? `${Math.round(place.distance)} m away` : `${(place.distance / 1000).toFixed(1)} km away`}</Text></View>
                  <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
                </Pressable>)}
              </View>
            </View>
            <Text style={styles.attribution} onPress={() => { void Linking.openURL('https://www.openstreetmap.org/copyright'); }}>© OpenStreetMap contributors</Text>
          </> : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  openButton: { marginTop: 14 },
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 20, paddingVertical: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: 1000, alignSelf: 'center' },
  headerText: { flex: 1, paddingRight: 12 }, title: { color: colors.text, fontSize: 27, letterSpacing: -0.7, fontWeight: '800' },
  subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.surface },
  content: { paddingHorizontal: 20, paddingBottom: 36, width: '100%', maxWidth: 1000, alignSelf: 'center' }, notice: { paddingVertical: 15, maxWidth: 480 },
  error: { color: colors.danger, textAlign: 'center', lineHeight: 20 }, retry: { marginTop: 12, minWidth: 150 },
  attribution: { color: colors.primary, fontSize: 11, marginVertical: 8 }, empty: { color: colors.textMuted, lineHeight: 20, marginVertical: 16 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  searchField: { flex: 1, minWidth: 0, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  searchText: { flex: 1, color: colors.text, paddingVertical: 9, fontSize: 15 },
  mapToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 46, paddingHorizontal: 12, backgroundColor: colors.primarySoft, borderRadius: 10 },
  results: { gap: 16 },
  split: { flexDirection: 'row', alignItems: 'flex-start' },
  pane: { minWidth: 0 },
  mapPaneWide: { flex: 5 },
  listPaneWide: { flex: 4 },
  listHeading: { color: colors.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border },
  placeIcon: { width: 36, height: 36, borderRadius: 9, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.65 },
  placeText: { flex: 1, marginRight: 12 }, name: { color: colors.text, fontSize: 15, fontWeight: '600' }, distance: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  select: { color: colors.primary, fontWeight: '700', fontSize: 13 },
});


