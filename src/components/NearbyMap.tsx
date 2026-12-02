import React from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { createNearbyMapDocument, type NearbyMapProps } from './nearbyMapDocument';

export function NearbyMap({ latitude, longitude, places, onSelect }: NearbyMapProps) {
  const html = createNearbyMapDocument(latitude, longitude, places);
  return <View style={styles.map}><WebView source={{ html }} originWhitelist={['*']} applicationNameForUserAgent="CampusFoodBuddy/1.0" style={styles.webview} accessibilityLabel="Map of nearby restaurants" onMessage={(event) => {
    try { const data = JSON.parse(event.nativeEvent.data); if (data.type === 'nearby-place' && typeof data.id === 'string' && places.some((place) => place.id === data.id)) onSelect(data.id); } catch { /* Ignore unexpected messages. */ }
  }} onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'} /></View>;
}

const styles = StyleSheet.create({ map: { height: 260, borderRadius: 16, overflow: 'hidden' }, webview: { flex: 1 } });

