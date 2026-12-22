import React, { useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { createNearbyMapDocument, handleMapMessage, NEARBY_MAP_HEIGHT, type MapPlace, type NearbyMapProps } from './nearbyMapDocument';

export const usesGoogleMaps = false;

type MapWindow = Window & { setNearbyMapPlaces?: (places: MapPlace[]) => void };

export function NearbyMap(props: NearbyMapProps) {
  const { latitude, longitude, places } = props;
  const frame = useRef<HTMLIFrameElement>(null);
  const current = useRef(props);
  current.current = props;
  const html = useMemo(() => createNearbyMapDocument(latitude, longitude), [latitude, longitude]);
  const pushPlaces = () => (frame.current?.contentWindow as MapWindow | null)?.setNearbyMapPlaces?.(current.current.places);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || typeof event.data !== 'string') return;
      handleMapMessage(event.data, current.current);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  useEffect(() => {
    (frame.current?.contentWindow as MapWindow | null)?.setNearbyMapPlaces?.(places);
  }, [places]);
  return <View style={styles.map}><iframe ref={frame} onLoad={pushPlaces} title="Map of nearby restaurants" sandbox="allow-scripts allow-same-origin" referrerPolicy="origin" srcDoc={html} style={{ border: 0, width: '100%', height: '100%' }} /></View>;
}

const styles = StyleSheet.create({ map: { height: NEARBY_MAP_HEIGHT } });

