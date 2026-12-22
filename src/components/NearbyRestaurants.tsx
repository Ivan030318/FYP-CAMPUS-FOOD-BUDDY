import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { colors } from '../theme/colors';
import { MAX_MEAL_OPTIONS, restaurantKey, type Restaurant } from '../services/mealPlan';
import { createRestaurantSearch, distanceInMeters, makePinnedPlace, restaurantTap, restaurantsNearSpot, type MapViewport, type NearbyPlace, type Point } from '../services/nearbyPlaces';
import { Button } from './Button';
import { NearbyMap, usesGoogleMaps } from './NearbyMap';
import type { MapState } from './nearbyMapDocument';

const restaurantSearch = createRestaurantSearch(AsyncStorage, Platform.OS !== 'web');

type SelectionHandler =
  | { onSelect: (name: string, place: NearbyPlace) => void; onSelectMany?: never }
  | { onSelect?: never; onSelectMany: (places: Restaurant[]) => void };

type Props = SelectionHandler & {
  buttonTitle?: string;
  renderTrigger?: (open: () => void) => React.ReactNode;
  autoLocate?: boolean;
};

export function NearbyRestaurants({ onSelect, onSelectMany, buttonTitle = 'Find nearby restaurants', renderTrigger, autoLocate = false }: Props) {
  const [visible, setVisible] = useState(false);
  const outerInsets = useSafeAreaInsets();
  const open = () => setVisible(true);
  return <>
    {renderTrigger ? renderTrigger(open) : <Button title={buttonTitle} variant="outline" onPress={open} style={styles.openButton} />}
    <Modal visible={visible} presentationStyle="fullScreen" animationType="slide" onRequestClose={() => setVisible(false)}>
      {visible ? <SafeAreaProvider style={styles.screen}>
        <RestaurantPicker topInset={outerInsets.top} bottomInset={outerInsets.bottom} autoLocate={autoLocate} close={() => setVisible(false)}
          onSelect={(place) => { setVisible(false); onSelect?.(place.name, place); }}
          onSelectMany={onSelectMany ? (places) => { setVisible(false); onSelectMany(places); } : undefined} />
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

function RestaurantPicker({ topInset, bottomInset, autoLocate, close, onSelect, onSelectMany }: {
  topInset: number; bottomInset: number; autoLocate: boolean; close: () => void;
  onSelect: (place: NearbyPlace) => void; onSelectMany?: (places: Restaurant[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 850;
  const [position, setPosition] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [listState, setListState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [query, setQuery] = useState('');
  const [mapState, setMapState] = useState<MapState | 'loading'>('loading');
  const [mapAttempt, setMapAttempt] = useState(0);
  const [pin, setPin] = useState<Point | null>(null);
  const [pinPlaces, setPinPlaces] = useState<NearbyPlace[]>([]);
  const [pinLookup, setPinLookup] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [pinMode, setPinMode] = useState<'lookup' | 'manual' | 'venue'>('lookup');
  const [pinName, setPinName] = useState('');
  const [pinError, setPinError] = useState('');
  const [selected, setSelected] = useState<Restaurant[]>([]);
  const [selectionError, setSelectionError] = useState('');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const resultsTop = useRef(0);
  const search = useRef<AbortController | null>(null);
  const lastViewport = useRef<MapViewport | undefined>(undefined);
  const active = useRef(false);
  const locationPending = useRef(false);
  const keyword = query.trim().toLowerCase();
  const results = useMemo(() => keyword ? places.filter(place => place.name.toLowerCase().includes(keyword)) : places, [places, keyword]);
  const knownPinPlaces = useMemo(() => position && pin ? restaurantsNearSpot(position, pin, places) : [], [position, pin, places]);
  const hasKnownPinPlaces = knownPinPlaces.length > 0;
  const spotOptions = hasKnownPinPlaces ? knownPinPlaces : pinPlaces;
  const multi = !!onSelectMany;
  const selectedKeys = useMemo(() => new Set(selected.map(restaurantKey)), [selected]);
  const selectedState = (place: Restaurant) => multi ? selectedKeys.has(restaurantKey(place)) : undefined;
  const namedPin = position && pin ? makePinnedPlace(position, pin, pinName) : null;
  const mapPlaces = useMemo(() => {
    if (!usesGoogleMaps) {
      return multi ? results.map(place => ({ ...place, selected: selectedKeys.has(restaurantKey(place)) })) : results;
    }
    // Google renders its own tappable labels. Only overlay explicit search hits
    // and the student's selections, including venues absent from the free list.
    const choices = selected.map(place => ({ ...place, id: restaurantKey(place), selected: true }));
    const hits = keyword ? results.filter(place => !selectedKeys.has(restaurantKey(place))) : [];
    return [...choices, ...hits].filter(place => !pin || place.latitude !== pin.latitude || place.longitude !== pin.longitude);
  }, [multi, results, selectedKeys, selected, keyword, pin]);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; search.current?.abort(); };
  }, []);

  useEffect(() => {
    if (!position || mapState !== 'loading') return;
    const timeout = setTimeout(() => setMapState('unavailable'), 11_000);
    return () => clearTimeout(timeout);
  }, [position, mapAttempt, mapState]);

  const findPlaces = useCallback(async (point: Point, viewport?: MapViewport) => {
    search.current?.abort();
    const request = new AbortController();
    search.current = request;
    setListState('loading');
    try {
      const matches = await restaurantSearch.nearby(point, request.signal, viewport);
      if (!request.signal.aborted) {
        setPlaces(previous => [...new Map([...previous, ...matches].map(place => [place.id, place])).values()]
          .sort((a, b) => a.distance - b.distance));
        setListState('ready');
      }
    } catch {
      if (!request.signal.aborted) setListState('unavailable');
    }
  }, []);

  const locate = useCallback(async () => {
    if (locationPending.current) return;
    locationPending.current = true;
    setLocating(true);
    setLocationError('');
    try {
      const point = await getPosition();
      if (!active.current) return;
      setMapState('loading');
      setPlaces([]);
      lastViewport.current = undefined;
      setPosition(point);
      void findPlaces(point);
    } catch (error) {
      if (active.current) setLocationError(error instanceof Error ? error.message : 'Could not get your location. Try again.');
    } finally {
      locationPending.current = false;
      if (active.current) setLocating(false);
    }
  }, [findPlaces]);

  useEffect(() => {
    if (!autoLocate) return;
    void Location.getForegroundPermissionsAsync().then(permission => {
      if (active.current && permission.granted) void locate();
    }).catch(() => { /* Keep the manual location button available. */ });
  }, [autoLocate, locate]);

  useEffect(() => {
    if (!position || !pin || pinMode !== 'lookup' || hasKnownPinPlaces) return;
    const request = new AbortController();
    setPinLookup('loading');
    // A quick second tap replaces the first one without sending an unnecessary query.
    const timer = setTimeout(() => {
      void restaurantSearch.atSpot(position, pin, request.signal).then(items => {
        if (request.signal.aborted) return;
        setPinPlaces(items);
        setPinLookup('ready');
      }).catch(() => {
        if (!request.signal.aborted) setPinLookup('unavailable');
      });
    }, 350);
    return () => { clearTimeout(timer); request.abort(); };
  }, [position, pin, pinMode, hasKnownPinPlaces]);

  function chooseRestaurant(place: NearbyPlace) {
    if (!multi) { onSelect(place); return; }
    const key = restaurantKey(place);
    if (selectedState(place)) {
      setSelected(items => items.filter(item => restaurantKey(item) !== key));
    } else if (selected.length < MAX_MEAL_OPTIONS) {
      const { name, latitude, longitude } = place;
      setSelected(items => items.some(item => restaurantKey(item) === key) || items.length >= MAX_MEAL_OPTIONS
        ? items : [...items, { name, latitude, longitude }]);
    } else {
      setSelectionError('Remove a restaurant before adding another.');
      return;
    }
    setSelectionError('');
    setPin(null);
  }

  function chooseById(id: string) {
    const place = places.find(item => item.id === id);
    if (place) chooseRestaurant(place);
  }

  function choosePin(point: Point, venueName?: string) {
    const tap = position && restaurantTap(position, point, usesGoogleMaps, venueName);
    if (!tap) {
      setPin(null);
      setPinError('Choose a point within 2 km of your location.');
      return;
    }
    setPinError('');
    setPinMode(tap.mode);
    setPinPlaces([]);
    setPinLookup('loading');
    setPinName(tap.name);
    setPin(tap.point);
  }

  function savePin() {
    if (namedPin) chooseRestaurant(namedPin);
  }

  const mapPanel = position ? <View style={[styles.pane, wide && styles.mapPaneWide]}>
    <View style={styles.mapFrame}>
      <NearbyMap key={mapAttempt} {...position} places={mapPlaces} preview={pin} onSelect={chooseById} onPin={choosePin} onState={setMapState}
        onViewport={viewport => { lastViewport.current = viewport; void findPlaces(position, viewport); }} />
      {mapState === 'loading' ? <View style={styles.mapMessage} pointerEvents="none"><ActivityIndicator color={colors.primary} size="small" /><Text style={styles.mapMessageText}>Loading map…</Text></View> : null}
      {mapState === 'unavailable' ? <View style={styles.mapMessage}>
        <Text style={styles.mapMessageText}>Map couldn’t load.</Text>
        <Pressable accessibilityRole="button" onPress={() => { setMapState('loading'); setMapAttempt(prev => prev + 1); }} style={styles.inlineButton}><Text style={styles.link}>Retry map</Text></Pressable>
      </View> : null}
    </View>
    {mapState === 'ready' ? <Text style={styles.caption}>{usesGoogleMaps
      ? 'Tap a restaurant label on Google Maps. Press and hold to name an unmarked spot.'
      : 'Tap a marker or a restaurant’s location to find its name.'}</Text> : null}
    {pinError ? <Text accessibilityRole="alert" style={styles.error}>{pinError}</Text> : null}
    {pin ? <View style={styles.pinForm} onLayout={({ nativeEvent: { layout } }) => {
      if (!wide) scroll.current?.scrollTo({ y: Math.max(0, resultsTop.current + layout.y - 12), animated: true });
    }}>
      {pinMode !== 'lookup' ? <>
        {pinMode === 'venue' && namedPin ? <View style={styles.venuePreview} accessibilityLiveRegion="polite">
          <View style={styles.placeIcon}><Ionicons name="location" size={19} color={colors.primary} /></View>
          <View style={styles.placeText}>
            <Text accessibilityRole="header" style={styles.name}>{namedPin.name}</Text>
            <Text style={styles.distance}>{formatDistance(namedPin.distance)} away</Text>
          </View>
        </View> : <>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Name this spot</Text>
          <TextInput accessibilityLabel="Pinned restaurant name" value={pinName} onChangeText={setPinName} placeholder="Restaurant name" placeholderTextColor={colors.textMuted} maxLength={100} style={styles.nameInput} />
        </>}
        <View style={styles.pinActions}>
          <Pressable accessibilityRole="button" onPress={() => setPin(null)} style={styles.inlineButton}><Text style={styles.link}>Cancel</Text></Pressable>
          <Button title={!multi ? 'Use this spot' : namedPin && selectedState(namedPin) ? 'Remove from options' : 'Add to options'}
            onPress={savePin} disabled={!namedPin} style={styles.usePin} />
        </View>
      </> : <>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Restaurants at this spot</Text>
        {spotOptions.length ? spotOptions.map(place => <RestaurantRow key={place.id} place={place} atSpot selected={selectedState(place)}
          onPress={() => chooseRestaurant({ ...place, distance: distanceInMeters(position, place) })} />)
          : <Text accessibilityLiveRegion="polite" style={styles.caption}>{pinLookup === 'loading' ? 'Looking up this spot…'
            : pinLookup === 'unavailable' ? 'Couldn’t look up this spot. Try again or enter the name manually.'
            : 'No named restaurants were found at this spot.'}</Text>}
        {pinLookup === 'unavailable' && !spotOptions.length ? <Pressable accessibilityRole="button" onPress={() => choosePin(pin)}
          style={styles.inlineButton}><Text style={styles.link}>Try this spot again</Text></Pressable> : null}
        <View style={styles.pinActions}>
          <Pressable accessibilityRole="button" onPress={() => setPin(null)} style={styles.inlineButton}><Text style={styles.link}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setPinMode('manual')} style={styles.inlineButton}><Text style={styles.link}>Enter name manually</Text></Pressable>
        </View>
      </>}
    </View> : null}
  </View> : null;

  const listPanel = position ? <View style={[styles.pane, wide && styles.listPaneWide]}>
    <View style={styles.listHeading}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{keyword ? 'Search results' : 'Nearby restaurants'}</Text>
      {listState === 'ready' && results.length > 0 ? <Text style={styles.resultCount}>{results.length} {results.length === 1 ? 'place' : 'places'}</Text> : null}
    </View>
    {usesGoogleMaps ? <Text style={styles.sourceNote}>List from OpenStreetMap. You can also choose places directly on Google Maps.</Text> : null}
    {results.map(place => <RestaurantRow key={place.id} place={place} selected={selectedState(place)} onPress={() => chooseById(place.id)} />)}
    {!results.length && listState === 'ready' ? <Text style={styles.caption}>{keyword ? 'No matches in the areas you’ve viewed. Move the map to search a different area.' : 'No restaurants in this area yet. Move the map to look nearby.'}</Text> : null}
    {listState !== 'ready' ? <View style={styles.listNotice}>
      <Text style={styles.caption}>{listState === 'loading' ? 'Looking here…' : 'Couldn’t load restaurants for this area.'}</Text>
      {listState === 'unavailable' ? <Pressable accessibilityRole="button" style={styles.inlineButton} onPress={() => { void findPlaces(position, lastViewport.current); }}><Text style={styles.link}>Retry search</Text></Pressable> : null}
    </View> : null}
  </View> : null;

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
    <View style={[styles.topBar, { paddingTop: Math.max(topInset, insets.top, Platform.OS === 'ios' ? 44 : 0) }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text accessibilityRole="header" style={styles.title}>{multi ? 'Suggest restaurants' : 'Choose a restaurant'}</Text>
          <Text style={styles.subtitle}>{multi ? `Choose up to ${MAX_MEAL_OPTIONS} · within 2 km` : 'Nearby · within 2 km'}</Text>
        </View>
        <Pressable onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close nearby restaurants"><Ionicons name="close" size={22} color={colors.text} /></Pressable>
      </View>
    </View>
    <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: multi ? 20 : Math.max(insets.bottom, bottomInset) + 20 }]} keyboardShouldPersistTaps="handled">
      {!position ? <View style={styles.start}>
        <View style={styles.locationIcon}><Ionicons name="location-outline" size={23} color={colors.primary} /></View>
        <Text style={styles.sectionTitle}>{locating ? 'Getting your location…' : 'Find restaurants near you'}</Text>
        {locationError ? <Text accessibilityRole="alert" style={styles.error}>{locationError}</Text>
          : <Text style={styles.caption}>{usesGoogleMaps
            ? 'Allow location access to see Google Maps and nearby suggestions from OpenStreetMap. Both services receive requests for the areas you view.'
            : 'Allow location access to open the map around you. OpenStreetMap receives requests for the map areas you view.'}</Text>}
        <Button title={locationError ? 'Try again' : 'Use my location'} onPress={() => { void locate(); }} loading={locating} style={styles.startButton} />
      </View> : <>
        <View style={styles.searchField}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput accessibilityLabel="Search nearby restaurants" placeholder={usesGoogleMaps ? 'Filter the nearby list by name' : 'Search restaurants by name'} placeholderTextColor={colors.textMuted}
            value={query} onChangeText={setQuery} returnKeyType="search" autoCorrect={false} style={styles.searchText} />
          {query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear restaurant search" hitSlop={4}
            onPress={() => setQuery('')} style={styles.clearSearch}><Ionicons name="close-circle" size={20} color={colors.textMuted} /></Pressable> : null}
        </View>
        <View style={[styles.results, wide && styles.split]} onLayout={({ nativeEvent }) => { resultsTop.current = nativeEvent.layout.y; }}>
          {mapPanel}{listPanel}
        </View>
        <Text style={styles.attribution} onPress={() => { void Linking.openURL('https://www.openstreetmap.org/copyright'); }}>© OpenStreetMap contributors</Text>
      </>}
    </ScrollView>
    {onSelectMany ? <View style={[styles.selectionFooter, { paddingBottom: Math.max(insets.bottom, bottomInset) + 10 }]}>
      <View style={styles.selectionBody}>
        {selected.length ? <View style={styles.selectedPills}>
          {selected.map(place => <Pressable key={restaurantKey(place)} accessibilityRole="button" accessibilityLabel={`Remove ${place.name}`}
            onPress={() => { setSelected(items => items.filter(item => restaurantKey(item) !== restaurantKey(place))); setSelectionError(''); }}
            style={styles.selectedPill}>
            <Text numberOfLines={1} style={styles.selectedName}>{place.name}</Text><Ionicons name="close" size={16} color={colors.primary} />
          </Pressable>)}
        </View> : null}
        {selectionError ? <Text accessibilityRole="alert" style={styles.error}>{selectionError}</Text> : null}
        <Button title={selected.length ? `Send ${selected.length} ${selected.length === 1 ? 'option' : 'options'}` : 'Select restaurants'}
          disabled={!selected.length} onPress={() => onSelectMany(selected)} />
      </View>
    </View> : null}
  </KeyboardAvoidingView>;
}

function formatDistance(metres: number) {
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;
}

function RestaurantRow({ place, onPress, atSpot = false, selected }: { place: NearbyPlace; onPress: () => void; atSpot?: boolean; selected?: boolean }) {
  const distance = formatDistance(place.distance);
  return <Pressable accessibilityRole={selected === undefined ? 'button' : 'checkbox'} accessibilityState={selected === undefined ? undefined : { checked: selected }}
    accessibilityLabel={`Select ${place.name}${atSpot ? ' at this spot' : ''}`} onPress={onPress}
    style={({ pressed }) => [styles.place, pressed && styles.pressed]}>
    <View style={styles.placeIcon}><Ionicons name="restaurant-outline" size={17} color={colors.primary} /></View>
    <View style={styles.placeText}><Text style={styles.name}>{place.name}</Text><Text style={styles.distance}>{distance} {atSpot ? 'from the spot' : 'away'}</Text></View>
    <Ionicons name={selected === undefined ? 'chevron-forward' : selected ? 'checkmark-circle' : 'ellipse-outline'} size={20}
      color={selected ? colors.primary : colors.textMuted} />
  </Pressable>;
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
  start: { width: '100%', maxWidth: 390, alignSelf: 'center', paddingVertical: 18 },
  startButton: { marginTop: 15 },
  locationIcon: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  results: { gap: 20, marginTop: 14 },
  split: { flexDirection: 'row', alignItems: 'flex-start' },
  pane: { minWidth: 0 },
  mapPaneWide: { flex: 5 },
  listPaneWide: { flex: 4 },
  mapFrame: { borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  mapMessage: { position: 'absolute', left: 8, right: 8, bottom: 22, padding: 8, borderRadius: 8, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', gap: 7 },
  mapMessageText: { flex: 1, fontSize: 13, color: colors.text },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 7 },
  caption: { fontSize: 13, color: colors.textMuted, marginTop: 6, lineHeight: 19 },
  error: { fontSize: 13, color: colors.danger, marginTop: 6, lineHeight: 19 },
  inlineButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 5 },
  link: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  attribution: { color: colors.textMuted, fontSize: 11, marginTop: 14 },
  listHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 },
  resultCount: { fontSize: 13, color: colors.textMuted },
  listNotice: { borderTopWidth: 1, borderColor: colors.border, paddingTop: 6 },
  sourceNote: { fontSize: 12, color: colors.textMuted, lineHeight: 17, marginBottom: 8 },
  venuePreview: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 5 },
  pinForm: { borderTopWidth: 1, borderColor: colors.border, marginTop: 12, paddingTop: 12 },
  nameInput: { minHeight: 46, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, color: colors.text, fontSize: 15 },
  pinActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  usePin: { paddingHorizontal: 18 },
  searchField: { flexDirection: 'row', alignItems: 'center', minHeight: 47, paddingHorizontal: 12, gap: 7, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  searchText: { flex: 1, minWidth: 0, fontSize: 15, color: colors.text, paddingVertical: 9 },
  clearSearch: { minWidth: 34, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border },
  selectionFooter: { backgroundColor: colors.card, borderTopWidth: 1, borderColor: colors.border, paddingHorizontal: 20, paddingTop: 10 },
  selectionBody: { width: '100%', maxWidth: 980, alignSelf: 'center', gap: 8 },
  selectedPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  selectedPill: { minHeight: 40, paddingHorizontal: 10, backgroundColor: colors.primarySoft, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  selectedName: { color: colors.text, fontSize: 12, flexShrink: 1 },
  placeIcon: { width: 34, height: 34, borderRadius: 8, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  placeText: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  distance: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  pressed: { opacity: 0.65 },
});


