import React, { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
  const open = () => { setVisible(true); setPlaces([]); setPosition(null); setError(''); };
  const selectPlace = (id: string) => {
    const place = places.find((item) => item.id === id);
    if (place) { onSelect(place.name, place); close(); }
  };

  return <>
    <Button title={buttonTitle} variant="outline" onPress={open} style={styles.openButton} />
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View style={styles.container}>
        <View style={styles.header}><View style={styles.headerText}><Text style={styles.title}>Choose a restaurant</Text><Text style={styles.subtitle}>Within 2 km of you</Text></View><Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close nearby restaurants"><Text style={styles.close}>Close</Text></Pressable></View>
        <ScrollView contentContainerStyle={styles.content}>
          {!position && !loading && !error ? <View style={styles.notice}><Text style={styles.empty}>To find nearby restaurants, allow location access. Your approximate location will be sent to OpenStreetMap and, if needed, a public Overpass search server (overpass-api.de, kumi.systems or private.coffee). You can also close this screen and enter a location manually.</Text><Button title="Use my location" onPress={() => { void search(); }} style={styles.retry} /></View> : null}
          {loading ? <View style={styles.notice}><ActivityIndicator color={colors.primary} /><Text style={styles.subtitle}>Finding nearby places…</Text></View> : null}
          {error ? <View style={styles.notice}><Text style={styles.error}>{error}</Text><Button title="Try again" variant="outline" onPress={() => { void search(); }} style={styles.retry} /></View> : null}
          {position ? <><NearbyMap latitude={position.latitude} longitude={position.longitude} places={places} onSelect={selectPlace} /><Text style={styles.attribution} onPress={() => { void Linking.openURL('https://www.openstreetmap.org/copyright'); }}>© OpenStreetMap contributors</Text><Text style={styles.listHeading}>Places nearby</Text></> : null}
          {!loading && !error && position && places.length === 0 ? <Text style={styles.empty}>No named restaurants were found within 2 km. You can enter a location manually.</Text> : null}
          {places.map((place) => <Pressable key={place.id} style={styles.place} onPress={() => selectPlace(place.id)} accessibilityRole="button" accessibilityLabel={`Select ${place.name}`}><View style={styles.placeText}><Text style={styles.name}>{place.name}</Text><Text style={styles.distance}>{place.distance < 1000 ? `${Math.round(place.distance)} m away` : `${(place.distance / 1000).toFixed(1)} km away`}</Text></View><Text style={styles.select}>Select ›</Text></Pressable>)}
          <Text style={styles.disclaimer}>Locations are provided by OpenStreetMap contributors and may be incomplete or out of date. Your location is sent to the map and restaurant services when you search.</Text>
        </ScrollView>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  openButton: { marginTop: 14 },
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: 720, alignSelf: 'center' },
  headerText: { flex: 1, paddingRight: 12 }, title: { color: colors.text, fontSize: 24, fontWeight: '700' },
  subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 4 }, close: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  content: { padding: 20, paddingTop: 0, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' }, notice: { padding: 20, alignItems: 'center' },
  error: { color: colors.danger, textAlign: 'center', lineHeight: 20 }, retry: { marginTop: 12, minWidth: 150 },
  attribution: { color: colors.primary, fontSize: 11, marginVertical: 8 }, empty: { color: colors.textMuted, lineHeight: 20, marginVertical: 16 },
  mapHint: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginBottom: 10 },
  listHeading: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 12, marginBottom: 4 },
  place: { flexDirection: 'row', alignItems: 'center', padding: 15, marginTop: 10, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  placeText: { flex: 1, marginRight: 12 }, name: { color: colors.text, fontSize: 15, fontWeight: '600' }, distance: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  select: { color: colors.primary, fontWeight: '600' }, disclaimer: { color: colors.textMuted, fontSize: 11, lineHeight: 17, marginTop: 18 },
});


