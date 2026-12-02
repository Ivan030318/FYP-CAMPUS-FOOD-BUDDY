import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { createNearbyMapDocument, handleMapMessage, type NearbyMapProps } from './nearbyMapDocument';

export function NearbyMap(props: NearbyMapProps) {
  const { latitude, longitude, places, onState } = props;
  const source = useMemo(() => ({ html: createNearbyMapDocument(latitude, longitude, places) }), [latitude, longitude, places]);
  return <View style={styles.map}><WebView source={source} originWhitelist={['*']} applicationNameForUserAgent="CampusFoodBuddy/1.0" style={styles.webview} accessibilityLabel="Map of nearby restaurants"
    onError={() => onState('unavailable')}
    onMessage={(event) => handleMapMessage(event.nativeEvent.data, props)}
    onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'} /></View>;
}

const styles = StyleSheet.create({ map: { height: 280 }, webview: { flex: 1, backgroundColor: 'transparent' } });

