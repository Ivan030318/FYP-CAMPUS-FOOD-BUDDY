import React, { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { restaurantViewport } from '../services/restaurantMap';
import { colors } from '../theme/colors';
import { NEARBY_MAP_HEIGHT, type NearbyMapProps } from './nearbyMapDocument';

export function GoogleRestaurantMap({ latitude, longitude, places, preview, onPin, onState, onViewport }: NearbyMapProps) {
  const map = useRef<MapView>(null);
  const home = { latitude, longitude, latitudeDelta: 0.008, longitudeDelta: 0.008 };

  return <View style={styles.frame}>
    <MapView ref={map} style={StyleSheet.absoluteFill} provider={PROVIDER_GOOGLE}
      initialRegion={home} mapType="standard" showsUserLocation showsMyLocationButton={false}
      showsPointsOfInterests poiClickEnabled toolbarEnabled={false} rotateEnabled={false} pitchEnabled={false}
      onMapReady={() => onState('ready')}
      onRegionChangeComplete={region => {
        const viewport = restaurantViewport(region);
        if (viewport) onViewport(viewport);
      }}
      onPoiClick={({ nativeEvent }) => onPin(nativeEvent.coordinate, nativeEvent.name)}
      onLongPress={({ nativeEvent }) => onPin(nativeEvent.coordinate)}>
      {places.map(place => <Marker key={place.id}
        coordinate={{ latitude: place.latitude, longitude: place.longitude }}
        pinColor={place.selected ? colors.secondary : colors.primary}
        accessibilityLabel={place.name} onPress={() => onPin(place, place.name)} />)}
      {preview ? <Marker coordinate={preview} pinColor={colors.navy} accessibilityLabel="Selected spot" /> : null}
    </MapView>
    <Pressable accessibilityRole="button" accessibilityLabel="Back to my location" style={styles.recenter}
      onPress={() => map.current?.animateToRegion(home, 250)}>
      <Ionicons name="locate-outline" size={22} color={colors.primary} />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  frame: { height: NEARBY_MAP_HEIGHT + 40 },
  recenter: { position: 'absolute', top: 10, right: 10, width: 44, height: 44, borderRadius: 12,
    borderColor: colors.border, borderWidth: 1, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', elevation: 3 },
});
