import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { createNearbyMapDocument, handleMapMessage, NEARBY_MAP_HEIGHT, updateMapPlacesScript, type NearbyMapProps } from './nearbyMapDocument';

const APP_USER_AGENT = 'CampusFoodBuddy/1.0 (+https://github.com/Ivan030318/FYP-CAMPUS-FOOD-BUDDY)';

export function NearbyMap(props: NearbyMapProps) {
  const { latitude, longitude, places, onState } = props;
  const webView = useRef<WebView<object>>(null);
  const source = useMemo(() => ({ html: createNearbyMapDocument(latitude, longitude) }), [latitude, longitude]);
  const placeScript = useMemo(() => updateMapPlacesScript(places), [places]);
  useEffect(() => { webView.current?.injectJavaScript(placeScript); }, [placeScript]);
  return <View style={styles.map}><WebView<object> ref={webView} source={source} originWhitelist={['*']} applicationNameForUserAgent={APP_USER_AGENT} style={styles.webview} accessibilityLabel="Map of nearby restaurants"
    onLoadEnd={() => webView.current?.injectJavaScript(placeScript)}
    onError={() => onState('unavailable')}
    onMessage={(event) => handleMapMessage(event.nativeEvent.data, props)}
    onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'} /></View>;
}

const styles = StyleSheet.create({ map: { height: NEARBY_MAP_HEIGHT }, webview: { flex: 1, backgroundColor: 'transparent' } });

