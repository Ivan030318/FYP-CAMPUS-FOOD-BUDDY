import React, { useEffect, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { createNearbyMapDocument, type NearbyMapProps } from './nearbyMapDocument';

export function NearbyMap({ latitude, longitude, places, onSelect }: NearbyMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || typeof event.data !== 'string') return;
      try { const data = JSON.parse(event.data); if (data.type === 'nearby-place' && typeof data.id === 'string' && places.some((place) => place.id === data.id)) onSelect(data.id); } catch { /* Ignore unexpected messages. */ }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onSelect, places]);
  return <View style={styles.map}><iframe ref={frame} title="Map of nearby restaurants" sandbox="allow-scripts allow-same-origin" referrerPolicy="origin" srcDoc={createNearbyMapDocument(latitude, longitude, places)} style={{ border: 0, width: '100%', height: '100%' }} /></View>;
}

const styles = StyleSheet.create({ map: { height: 260, borderRadius: 16, overflow: 'hidden' } });

