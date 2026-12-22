import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { WebView } from 'react-native-webview';
import { googleMapMode, googlePreviewPage, isPreviewMessageSource } from '../services/restaurantMap';
import { browserMapMessage, handleMapMessage, NEARBY_MAP_HEIGHT, webKey, type NearbyMapProps } from './nearbyMapDocument';

const expoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const page = googlePreviewPage(process.env.EXPO_PUBLIC_GOOGLE_MAPS_PREVIEW_ORIGIN, __DEV__);
export const mapMode = googleMapMode(Platform.OS, expoGo, Constants.expoConfig?.extra?.nativeGoogleMaps, webKey, page);

export function NearbyMap(props: NearbyMapProps) {
  if (mapMode === 'native') {
    const { GoogleRestaurantMap } = require('./GoogleRestaurantMap') as typeof import('./GoogleRestaurantMap');
    return <GoogleRestaurantMap {...props} />;
  }
  if (mapMode === 'browser' && page) return <GooglePreview {...props} uri={page} />;
  return null;
}

function GooglePreview({ uri, ...props }: NearbyMapProps & { uri: string }) {
  const webView = useRef<WebView<object>>(null);
  const source = useMemo(() => ({ uri }), [uri]);
  const message = browserMapMessage(props);
  const send = () => webView.current?.postMessage(message);
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) webView.current?.postMessage(message);
  }, [message]);
  return <View style={styles.map}><WebView<object>
    ref={webView} source={source} style={styles.webview} accessibilityLabel="Google Maps restaurant picker"
    onLoadStart={() => { loaded.current = false; }}
    onLoad={({ nativeEvent }) => {
      if (nativeEvent.url !== uri) { props.onState('unavailable'); return; }
      loaded.current = true;
      send();
    }}
    onError={() => props.onState('unavailable')}
    onHttpError={() => props.onState('unavailable')}
    onMessage={({ nativeEvent }) => {
      if (loaded.current && isPreviewMessageSource(nativeEvent.url, uri, Platform.OS === 'android')) {
        handleMapMessage(nativeEvent.data, props);
      }
    }}
    onShouldStartLoadWithRequest={request => request.url === uri || request.url === 'about:blank'}
    scrollEnabled={false} allowFileAccess={false} javaScriptCanOpenWindowsAutomatically={false}
  /></View>;
}

const styles = StyleSheet.create({ map: { height: NEARBY_MAP_HEIGHT }, webview: { flex: 1, backgroundColor: 'transparent' } });
