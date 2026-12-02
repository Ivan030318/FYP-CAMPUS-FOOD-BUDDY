import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { colors } from '../theme/colors';
import { distanceInMeters, fetchNearbyPlaces, makePinnedPlace, SEARCH_RADIUS, type NearbyPlace, type Point } from '../services/nearbyPlaces';
import { Button } from './Button';
import { NearbyMap } from './NearbyMap';
import type { MapState } from './nearbyMapDocument';

type Props = { onSelect: (name: string, place: NearbyPlace) => void; buttonTitle?: string };

export function NearbyRestaurants({ onSelect, buttonTitle = 'Find nearby restaurants' }: Props) {
  const [visible, setVisible] = useState(false);
  const outerInsets = useSafeAreaInsets();
  return <>
    <Button title={buttonTitle} variant="outline" onPress={() => setVisible(true)} style={styles.openButton} />
    <Modal visible={visible} presentationStyle="fullScreen" animationType="slide" onRequestClose={() => setVisible(false)}>
      {visible ? <SafeAreaProvider style={styles.screen}>
        <RestaurantPicker topInset={outerInsets.top} bottomInset={outerInsets.bottom} close={() => setVisible(false)}
          onSelect={(place) => { onSelect(place.name, place); setVisible(false); }} />
      </SafeAreaProvider> : null}
    </Modal>
  </>;
}

async function getPosition(): Promise<Point> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Allow location access to see what’s nearby.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const location = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Could not get your location in time. Check that location services are on, then try again.')), 12_000); }),
    ]);
    return { latitude: location.coords.latitude, longitude: location.coords.longitude };
  } finally { if (timer) clearTimeout(timer); }
}

function RestaurantPicker({ topInset, bottomInset, close, onSelect }: { topInset: number; bottomInset: number; close: () => void; onSelect: (place: NearbyPlace) => void }) {
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 850;
  const [position, setPosition] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [listState, setListState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'map' | 'list'>('map');
  const [mapState, setMapState] = useState<MapState | 'loading'>('loading');
  const [mapAttempt, setMapAttempt] = useState(0);
  const [pin, setPin] = useState<Point | null>(null);
  const [pinName, setPinName] = useState('');
  const [pinError, setPinError] = useState('');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const search = useRef<AbortController | null>(null);
  const active = useRef(false);
  const locationPending = useRef(false);
  const showMap = wide || tab === 'map';
  const results = places.filter(place => place.name.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; search.current?.abort(); };
  }, []);

  useEffect(() => {
    if (!position || !showMap || mapState !== 'loading') return;
    const timeout = setTimeout(() => setMapState('unavailable'), 11_000);
    return () => clearTimeout(timeout);
  }, [position, mapAttempt, mapState, showMap]);

  async function findPlaces(point: Point) {
    search.current?.abort();
    const request = new AbortController();
    search.current = request;
    setListState('loading');
    try {
      const matches = await fetchNearbyPlaces(point, request.signal);
      if (!request.signal.aborted) {
        setPlaces(matches);
        setListState('ready');
      }
    } catch {
      if (!request.signal.aborted) setListState('unavailable');
    }
  }

  async function locate() {
    if (locationPending.current) return;
    locationPending.current = true;
    setLocating(true);
    setLocationError('');
    try {
      const point = await getPosition();
      if (!active.current) return;
      setMapState('loading');
      setPosition(point);
      void findPlaces(point);
    } catch (error) {
      if (active.current) setLocationError(error instanceof Error ? error.message : 'Could not get your location. Try again.');
    } finally {
      locationPending.current = false;
      if (active.current) setLocating(false);
    }
  }

  function chooseById(id: string) {
    const place = places.find(item => item.id === id);
    if (place) onSelect(place);
  }

  function choosePin(point: Point) {
    if (!position || distanceInMeters(position, point) > SEARCH_RADIUS) {
      setPinError('Choose a point within 2 km of your location.');
      return;
    }
    setPinError('');
    setPinName('');
    setPin(point);
  }

  function savePin() {
    if (!position || !pin) return;
    const place = makePinnedPlace(position, pin, pinName);
    if (place) onSelect(place);
  }

  const mapPanel = position && showMap ? <View style={[styles.pane, wide && styles.mapPaneWide]}>
    <View style={styles.mapFrame}>
      <NearbyMap key={mapAttempt} {...position} places={places} onSelect={chooseById} onPin={choosePin} onState={setMapState} />
      {mapState === 'loading' ? <View style={styles.mapMessage} pointerEvents="none"><ActivityIndicator color={colors.primary} size="small" /><Text style={styles.mapMessageText}>Loading map…</Text></View> : null}
      {mapState === 'unavailable' ? <View style={styles.mapMessage}>
        <Text style={styles.mapMessageText}>Map couldn’t load.</Text>
        <Pressable accessibilityRole="button" onPress={() => { setMapState('loading'); setMapAttempt(prev => prev + 1); }} style={styles.inlineButton}><Text style={styles.link}>Retry map</Text></Pressable>
      </View> : null}
    </View>
    <Text style={styles.caption}>{mapState === 'ready'
      ? (places.length ? 'Choose a restaurant marker, or tap the map to mark a location.' : 'Tap the restaurant’s location on the map to mark it.')
      : 'The restaurant list loads separately from the map.'}</Text>
    {pinError ? <Text accessibilityRole="alert" style={styles.error}>{pinError}</Text> : null}
    {pin ? <View style={styles.pinForm} onLayout={() => { if (!wide) scroll.current?.scrollToEnd({ animated: true }); }}>
      <Text style={styles.sectionTitle}>Name this spot</Text>
      <TextInput accessibilityLabel="Pinned restaurant name" value={pinName} onChangeText={setPinName} placeholder="Restaurant name" placeholderTextColor={colors.textMuted} maxLength={100} style={styles.nameInput} />
      <View style={styles.pinActions}>
        <Pressable accessibilityRole="button" onPress={() => setPin(null)} style={styles.inlineButton}><Text style={styles.link}>Cancel</Text></Pressable>
        <Button title="Use this spot" onPress={savePin} disabled={!pinName.trim()} style={styles.usePin} />
      </View>
    </View> : null}
  </View> : null;

  const listPanel = position && (wide || tab === 'list') ? <View style={[styles.pane, wide && styles.listPaneWide]}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>Places nearby</Text>
    {listState === 'ready' ? <>
      <View style={styles.searchField}><Ionicons name="search-outline" size={18} color={colors.textMuted} /><TextInput accessibilityLabel="Filter restaurants by name" placeholder="Filter by name" placeholderTextColor={colors.textMuted} value={query} onChangeText={setQuery} style={styles.searchText} /></View>
      {results.length ? results.map(place => <Pressable key={place.id} accessibilityRole="button" accessibilityLabel={`Select ${place.name}`} onPress={() => chooseById(place.id)} style={({ pressed }) => [styles.place, pressed && styles.pressed]}>
        <View style={styles.placeIcon}><Ionicons name="restaurant-outline" size={17} color={colors.primary} /></View>
        <View style={styles.placeText}><Text style={styles.name}>{place.name}</Text><Text style={styles.distance}>{place.distance < 1000 ? `${Math.round(place.distance)} m away` : `${(place.distance / 1000).toFixed(1)} km away`}</Text></View>
        <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
      </Pressable>) : <Text style={styles.caption}>{query.trim() ? 'No matches for that name.' : 'No named restaurants were found. You can mark a spot on the map.'}</Text>}
    </> : <View style={styles.listNotice}>
      <Text style={styles.caption}>{listState === 'loading' ? 'Searching for restaurants…' : 'Restaurant search is unavailable. You can still mark a spot on the map.'}</Text>
      {listState === 'unavailable' ? <Pressable accessibilityRole="button" style={styles.inlineButton} onPress={() => { void findPlaces(position); }}><Text style={styles.link}>Retry list</Text></Pressable> : null}
    </View>}
  </View> : null;

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
    <View style={[styles.topBar, { paddingTop: Math.max(topInset, insets.top, Platform.OS === 'ios' ? 44 : 0) }]}>
      <View style={styles.header}>
        <View style={styles.headerText}><Text accessibilityRole="header" style={styles.title}>Choose a restaurant</Text><Text style={styles.subtitle}>Nearby · within 2 km</Text></View>
        <Pressable onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close nearby restaurants"><Ionicons name="close" size={22} color={colors.text} /></Pressable>
      </View>
      {position && !wide ? <View style={styles.tabs} accessibilityRole="tablist">
        {(['map', 'list'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }}
          onPress={() => { if (tab === value) return; if (value === 'map') setMapState('loading'); setTab(value); }}
          style={[styles.tab, tab === value && styles.tabActive]}>
          <Ionicons name={value === 'map' ? 'map-outline' : 'list-outline'} size={16} color={tab === value ? colors.primary : colors.textMuted} />
          <Text style={[styles.tabText, tab === value && styles.tabTextActive]}>{value === 'map' ? 'Map' : 'List'}</Text>
          {value === 'list' && listState === 'loading' ? <ActivityIndicator size="small" color={colors.textMuted} /> : null}
        </Pressable>)}
      </View> : null}
    </View>
    <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, bottomInset) + 20 }]} keyboardShouldPersistTaps="handled">
      {!position ? <View style={styles.start}>
        <View style={styles.locationIcon}><Ionicons name="location-outline" size={23} color={colors.primary} /></View>
        <Text style={styles.sectionTitle}>{locating ? 'Getting your location…' : 'Find restaurants near you'}</Text>
        {locationError ? <Text accessibilityRole="alert" style={styles.error}>{locationError}</Text>
          : <Text style={styles.caption}>Allow location access to open the map. {Platform.OS === 'ios' ? 'The iPhone map uses Apple Maps. ' : ''}A rounded location is sent for nearby restaurant search.</Text>}
        <Button title={locationError ? 'Try again' : 'Use my location'} onPress={() => { void locate(); }} loading={locating} style={styles.startButton} />
      </View> : <>
        <View style={[styles.results, wide && styles.split]}>{mapPanel}{listPanel}</View>
        <Text style={styles.attribution} onPress={() => { void Linking.openURL('https://www.openstreetmap.org/copyright'); }}>{Platform.OS === 'ios' ? 'Restaurant data: ' : ''}© OpenStreetMap contributors</Text>
      </>}
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  openButton: { marginTop: 10 },
  screen: { flex: 1, backgroundColor: colors.background },
  topBar: { backgroundColor: colors.card, borderBottomWidth: 1, borderColor: colors.border },
  header: { width: '100%', maxWidth: 1020, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 12 },
  headerText: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontSize: 23, fontWeight: '800', letterSpacing: -0.55 },
  subtitle: { color: colors.textMuted, fontSize: 13, marginTop: 3 },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.surface },
  content: { width: '100%', maxWidth: 1020, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 16 },
  tabs: { marginHorizontal: 20, flexDirection: 'row', gap: 4 },
  tab: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderBottomWidth: 2, borderColor: 'transparent' },
  tabActive: { borderColor: colors.primary },
  tabText: { fontWeight: '600', color: colors.textMuted, fontSize: 14 },
  tabTextActive: { color: colors.primary },
  start: { width: '100%', maxWidth: 390, alignSelf: 'center', paddingVertical: 18 },
  startButton: { marginTop: 15 },
  locationIcon: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  results: { gap: 20 },
  split: { flexDirection: 'row', alignItems: 'flex-start' },
  pane: { minWidth: 0 },
  mapPaneWide: { flex: 5 },
  listPaneWide: { flex: 4 },
  mapFrame: { borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  mapMessage: { position: 'absolute', left: 8, right: 8, bottom: 22, padding: 8, borderRadius: 8, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', gap: 7 },
  mapMessageText: { flex: 1, fontSize: 13, color: colors.text },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 7 },
  caption: { fontSize: 13, color: colors.textMuted, marginTop: 6, lineHeight: 19 },
  error: { fontSize: 13, color: colors.danger, marginTop: 6, lineHeight: 19 },
  inlineButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 5 },
  link: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  attribution: { color: colors.textMuted, fontSize: 11, marginTop: 14 },
  listNotice: { borderTopWidth: 1, borderColor: colors.border, paddingTop: 6 },
  pinForm: { borderTopWidth: 1, borderColor: colors.border, marginTop: 12, paddingTop: 12 },
  nameInput: { minHeight: 46, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, color: colors.text, fontSize: 15 },
  pinActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  usePin: { paddingHorizontal: 18 },
  searchField: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 11, gap: 7, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  searchText: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 9 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border },
  placeIcon: { width: 34, height: 34, borderRadius: 8, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  placeText: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  distance: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  pressed: { opacity: 0.65 },
});


