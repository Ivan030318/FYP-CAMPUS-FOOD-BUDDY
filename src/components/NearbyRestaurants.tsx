import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { getPosition } from '../services/currentPosition';
import { colors } from '../theme/colors';
import { MAX_MEAL_OPTIONS, restaurantKey, type Restaurant } from '../services/mealPlan';
import { createRestaurantSearch, distanceInMeters, makePinnedPlace, restaurantsNearSpot, SEARCH_RADIUS, type MapViewport, type NearbyPlace, type Point } from '../services/nearbyPlaces';
import { Button } from './Button';
import { useMealSuggestions, type MealPair } from './useMealSuggestions';
import { NearbyMap } from './NearbyMap';
import type { MapState } from './nearbyMapDocument';

const restaurantSearch = createRestaurantSearch(AsyncStorage, Platform.OS !== 'web');

type SelectionHandler =
  | { onSelect: (name: string, place: NearbyPlace) => void; onSelectMany?: never }
  | { onSelect?: never; onSelectMany: (places: Restaurant[]) => void };

type Props = SelectionHandler & {
  pair?: MealPair;
  buttonTitle?: string;
  renderTrigger?: (open: () => void) => React.ReactNode;
  autoLocate?: boolean;
};

export function NearbyRestaurants({ pair, onSelect, onSelectMany, buttonTitle = 'Find nearby restaurants', renderTrigger, autoLocate = false }: Props) {
  const [visible, setVisible] = useState(false);
  const outerInsets = useSafeAreaInsets();
  const open = () => setVisible(true);
  return <>
    {renderTrigger ? renderTrigger(open) : <Button title={buttonTitle} variant="outline" onPress={open} style={styles.openButton} />}
    <Modal visible={visible} presentationStyle="fullScreen" animationType="slide" onRequestClose={() => setVisible(false)}>
      {visible ? <SafeAreaProvider style={styles.screen}>
        <RestaurantPicker pair={pair} topInset={outerInsets.top} bottomInset={outerInsets.bottom} autoLocate={autoLocate} close={() => setVisible(false)}
          onSelect={(place) => { setVisible(false); onSelect?.(place.name, place); }}
          onSelectMany={onSelectMany ? (places) => { setVisible(false); onSelectMany(places); } : undefined} />
      </SafeAreaProvider> : null}
    </Modal>
  </>;
}

function RestaurantPicker({ pair, topInset, bottomInset, autoLocate, close, onSelect, onSelectMany }: {
  pair?: MealPair; topInset: number; bottomInset: number; autoLocate: boolean; close: () => void;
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
  const [manualPin, setManualPin] = useState(false);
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
  const forMeal = !!pair;
  const [nearest, setNearest] = useState(false);
  const [limit, setLimit] = useState(15);
  const suggestions = useMealSuggestions(position ? pair : undefined, results);
  const joint = !nearest && suggestions;
  const rows = joint ? joint.ranked : results.map(place => ({ place, reason: '' }));
  const knownPinPlaces = useMemo(() => position && pin ? restaurantsNearSpot(position, pin, places) : [], [position, pin, places]);
  const hasKnownPinPlaces = knownPinPlaces.length > 0;
  const spotOptions = hasKnownPinPlaces ? knownPinPlaces : pinPlaces;
  const multi = !!onSelectMany;
  const selectedKeys = useMemo(() => new Set(selected.map(restaurantKey)), [selected]);
  const selectedState = (place: Restaurant) => multi ? selectedKeys.has(restaurantKey(place)) : undefined;
  const mapPlaces = useMemo(() => multi ? results.map(place => ({ ...place, selected: selectedKeys.has(restaurantKey(place)) })) : results,
    [multi, results, selectedKeys]);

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
      const matches = forMeal
        ? await restaurantSearch.forMeal(point, request.signal)
        : await restaurantSearch.nearby(point, request.signal, viewport);
      if (!request.signal.aborted) {
        setPlaces(previous => [...new Map([...previous, ...matches].map(place => [place.id, place])).values()]
          .sort((a, b) => a.distance - b.distance));
        setListState('ready');
      }
    } catch {
      if (!request.signal.aborted) setListState('unavailable');
    }
  }, [forMeal]);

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
    if (!position || !pin || manualPin || hasKnownPinPlaces) return;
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
  }, [position, pin, manualPin, hasKnownPinPlaces]);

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

  function choosePin(point: Point) {
    if (!position || distanceInMeters(position, point) > SEARCH_RADIUS) {
      setPin(null);
      setPinError('Choose a point within 2 km of your location.');
      return;
    }
    setPinError('');
    setManualPin(false);
    setPinPlaces([]);
    setPinLookup('loading');
    setPinName('');
    setPin(point);
  }

  function savePin() {
    if (!position || !pin) return;
    const place = makePinnedPlace(position, pin, pinName);
    if (place) chooseRestaurant(place);
  }

  const mapPanel = position ? <View style={[styles.pane, wide && styles.mapPaneWide]}>
    <View style={styles.mapFrame}>
      <NearbyMap key={mapAttempt} {...position} places={mapPlaces} onSelect={chooseById} onPin={choosePin} onState={setMapState}
        onViewport={viewport => { if (forMeal) return; lastViewport.current = viewport; void findPlaces(position, viewport); }} />
      {mapState === 'loading' ? <View style={styles.mapMessage} pointerEvents="none"><ActivityIndicator color={colors.primary} size="small" /><Text style={styles.mapMessageText}>Loading map…</Text></View> : null}
      {mapState === 'unavailable' ? <View style={styles.mapMessage}>
        <Text style={styles.mapMessageText}>Map couldn’t load.</Text>
        <Pressable accessibilityRole="button" onPress={() => { setMapState('loading'); setMapAttempt(prev => prev + 1); }} style={styles.inlineButton}><Text style={styles.link}>Retry map</Text></Pressable>
      </View> : null}
    </View>
    {mapState === 'ready' ? <Text style={styles.caption}>Tap a marker or a restaurant’s location to find its name.</Text> : null}
    {pinError ? <Text accessibilityRole="alert" style={styles.error}>{pinError}</Text> : null}
    {pin ? <View style={styles.pinForm} onLayout={({ nativeEvent: { layout } }) => {
      if (!wide) scroll.current?.scrollTo({ y: Math.max(0, resultsTop.current + layout.y - 12), animated: true });
    }}>
      {manualPin ? <>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Name this spot</Text>
        <TextInput accessibilityLabel="Pinned restaurant name" value={pinName} onChangeText={setPinName} placeholder="Restaurant name" placeholderTextColor={colors.textMuted} maxLength={100} style={styles.nameInput} />
        <View style={styles.pinActions}>
          <Pressable accessibilityRole="button" onPress={() => setPin(null)} style={styles.inlineButton}><Text style={styles.link}>Cancel</Text></Pressable>
          <Button title="Use this spot" onPress={savePin} disabled={!pinName.trim()} style={styles.usePin} />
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
          <Pressable accessibilityRole="button" onPress={() => setManualPin(true)} style={styles.inlineButton}><Text style={styles.link}>Enter name manually</Text></Pressable>
        </View>
      </>}
    </View> : null}
  </View> : null;

  const listPanel = position ? <View style={[styles.pane, wide && styles.listPaneWide]}>
    <View style={styles.listHeading}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{keyword ? 'Search results' : joint ? 'For you both' : 'Nearby restaurants'}</Text>
      {listState === 'ready' && results.length > 0 ? <Text style={styles.resultCount}>{results.length} {results.length === 1 ? 'place' : 'places'}</Text> : null}
    </View>
    {suggestions ? <View style={styles.sort}>
      <Text style={styles.sortNote}>{!joint ? 'Closest to you first' : [
        joint.hasOverlap && 'Within about 2 km of both areas',
        joint.hasFood && 'Shared food preferences',
      ].filter(Boolean).join(' · ')}</Text>
      <Pressable accessibilityRole="button" onPress={() => { setNearest(value => !value); setLimit(15); }}
        style={({ pressed }) => [styles.inlineButton, pressed && styles.pressed]}>
        <Text style={styles.link}>{nearest ? 'For you both' : 'Nearest first'}</Text>
      </Pressable>
    </View> : null}
    {joint && joint.hasFood ? <Text style={styles.source}>Food hints come from names and map tags. Check dietary needs with the restaurant.</Text> : null}
    {(forMeal ? rows.slice(0, limit) : rows).map(({ place, reason }) =>
      <RestaurantRow key={place.id} place={place} reason={reason} selected={selectedState(place)} onPress={() => chooseById(place.id)} />)}
    {forMeal && rows.length > limit ? <Pressable accessibilityRole="button" style={styles.inlineButton} onPress={() => setLimit(n => n + 15)}>
      <Text style={styles.link}>Show more restaurants</Text>
    </Pressable> : null}
    {!results.length && listState === 'ready' ? <Text style={styles.caption}>{forMeal ? (keyword ? 'No nearby matches. Try another name.' : 'No restaurants found within 2 km. Tap the map to add a spot.') : keyword ? 'No matches in the areas you’ve viewed. Move the map to search a different area.' : 'No restaurants in this area yet. Move the map to look nearby.'}</Text> : null}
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
          : <Text style={styles.caption}>Allow location access to open the map around you. OpenStreetMap receives requests for the map areas you view.</Text>}
        <Button title={locationError ? 'Try again' : 'Use my location'} onPress={() => { void locate(); }} loading={locating} style={styles.startButton} />
      </View> : <>
        <View style={styles.searchField}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput accessibilityLabel="Search nearby restaurants" placeholder="Search restaurants by name" placeholderTextColor={colors.textMuted}
            value={query} onChangeText={text => { setQuery(text); setLimit(15); }} returnKeyType="search" autoCorrect={false} style={styles.searchText} />
          {query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear restaurant search" hitSlop={4}
            onPress={() => { setQuery(''); setLimit(15); }} style={styles.clearSearch}><Ionicons name="close-circle" size={20} color={colors.textMuted} /></Pressable> : null}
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

function RestaurantRow({ place, reason, onPress, atSpot = false, selected }: { reason?: string; place: NearbyPlace; onPress: () => void; atSpot?: boolean; selected?: boolean }) {
  const distance = place.distance < 1000 ? `${Math.round(place.distance)} m` : `${(place.distance / 1000).toFixed(1)} km`;
  return <Pressable accessibilityRole={selected === undefined ? 'button' : 'checkbox'} accessibilityState={selected === undefined ? undefined : { checked: selected }}
    accessibilityLabel={`Select ${place.name}${atSpot ? ' at this spot' : ''}${reason ? ', ' + reason : ''}`} onPress={onPress}
    style={({ pressed }) => [styles.place, pressed && styles.pressed]}>
    <View style={[styles.placeIcon, !!reason && styles.suggested]}>
      <Ionicons name={reason ? 'sparkles-outline' : 'restaurant-outline'} size={17} color={reason ? colors.secondary : colors.primary} />
    </View>
    <View style={styles.placeText}>
      <Text style={styles.name}>{place.name}</Text>
      <Text style={styles.distance}>{distance} {atSpot ? 'from the spot' : 'away'}
        {reason ? <Text style={styles.reason}> · {reason}</Text> : null}
      </Text>
    </View>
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
  sort: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sortNote: { flex: 1, color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  source: { fontSize: 12, color: colors.textMuted, lineHeight: 17, marginBottom: 8 },
  suggested: { backgroundColor: colors.secondarySoft },
  reason: { color: colors.secondary, fontWeight: '600' },
  listHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 },
  resultCount: { fontSize: 13, color: colors.textMuted },
  listNotice: { borderTopWidth: 1, borderColor: colors.border, paddingTop: 6 },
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


