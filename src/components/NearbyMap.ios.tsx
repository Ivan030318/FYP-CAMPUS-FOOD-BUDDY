import React from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { colors } from '../theme/colors';
import type { NearbyMapProps } from './nearbyMapDocument';

export function NearbyMap({ latitude, longitude, places, onSelect, onPin, onState }: NearbyMapProps) {
  return (
    <MapView
      style={styles.map}
      accessibilityLabel="Map of nearby restaurants"
      initialRegion={{ latitude, longitude, latitudeDelta: 0.025, longitudeDelta: 0.025 }}
      showsPointsOfInterests
      onMapReady={() => onState('ready')}
      onPress={({ nativeEvent }) => onPin(nativeEvent.coordinate)}
    >
      <Marker coordinate={{ latitude, longitude }} pinColor="#246daa" title="Your approximate location" stopPropagation />
      {places.map(place => (
        <Marker
          key={place.id}
          identifier={place.id}
          coordinate={{ latitude: place.latitude, longitude: place.longitude }}
          pinColor={colors.primary}
          title={place.name}
          stopPropagation
          onPress={() => onSelect(place.id)}
        />
      ))}
    </MapView>
  );
}

const styles = StyleSheet.create({ map: { width: '100%', height: 280 } });
