import React, { useEffect, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { googleMapMode } from '../services/restaurantMap';
import { browserMapMessage, handleMapMessage, NEARBY_MAP_HEIGHT, webKey, type NearbyMapProps } from './nearbyMapDocument';

export const mapMode = googleMapMode('web', false, undefined, webKey, null);

export function NearbyMap(props: NearbyMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const current = useRef(props);
  current.current = props;
  const message = browserMapMessage(props);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow
        || typeof event.data !== 'string') return;
      handleMapMessage(event.data, current.current);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  useEffect(() => {
    frame.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [message]);
  if (mapMode !== 'browser') return null;
  return <View style={styles.map}><iframe ref={frame} src="/restaurant-map.html" title="Google Maps restaurant picker"
    onLoad={() => frame.current?.contentWindow?.postMessage(message, window.location.origin)}
    onError={() => props.onState('unavailable')} referrerPolicy="origin"
    style={{ border: 0, width: '100%', height: '100%' }} /></View>;
}

const styles = StyleSheet.create({ map: { height: NEARBY_MAP_HEIGHT } });
