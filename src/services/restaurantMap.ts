import type { MapViewport, Point } from './nearbyPlaces';

// Expo Go includes Google Maps on Android, but only Apple Maps on iOS.
// For installed builds, check the corresponding platform's native configuration.
export function supportsGoogleMap(
  platform: string, expoGo: boolean, configured?: { ios?: boolean; android?: boolean }
) {
  if (platform === 'ios') return !expoGo && configured?.ios === true;
  return platform === 'android' && (expoGo || configured?.android === true);
}

export type GoogleMapMode = 'native' | 'browser' | 'unconfigured';

export function googleMapMode(platform: string, expoGo: boolean,
  configured: { ios?: boolean; android?: boolean } | undefined,
  webKey: string, previewPage: string | null): GoogleMapMode {
  // An explicitly configured preview uses one Google page in both Expo Go clients.
  if (webKey.trim() && (platform === 'web' || (expoGo && previewPage))) return 'browser';
  if (supportsGoogleMap(platform, expoGo, configured)) return 'native';
  return 'unconfigured';
}

// Never load a mobile preview from a location supplied by a chat, link or map event.
export function googlePreviewPage(origin: string | undefined, development: boolean): string | null {
  const match = /^(https?):\/\/([a-z0-9.-]+)(?::(\d{1,5}))?\/?$/i.exec(origin?.trim() ?? '');
  if (!match) return null;
  const scheme = match[1].toLowerCase();
  const host = match[2].toLowerCase();
  const port = match[3] ? Number(match[3]) : undefined;
  if (!host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(part))) return null;
  if (port !== undefined && (port < 1 || port > 65535)) return null;
  if (/^[\d.]+$/.test(host) && (host.split('.').length !== 4
    || host.split('.').some(part => Number(part) > 255 || String(Number(part)) !== part))) return null;
  const local = /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(host);
  if (scheme === 'http' && !(development && local)) return null;
  const defaultPort = scheme === 'https' ? 443 : 80;
  const suffix = port && port !== defaultPort ? ':' + port : '';
  return scheme + '://' + host + suffix + '/restaurant-map.html';
}

// WebKit reports the frame's URL. Android WebMessageListener reports just the origin.
export function isPreviewMessageSource(source: string, page: string, android: boolean) {
  if (source === page) return true;
  const origin = page.slice(0, page.lastIndexOf('/'));
  return android && (source === origin || source === origin + '/');
}

export function restaurantViewport(region: Point & { latitudeDelta: number; longitudeDelta: number }): MapViewport | null {
  const { latitude, longitude, latitudeDelta, longitudeDelta } = region;
  if (![latitude, longitude, latitudeDelta, longitudeDelta].every(Number.isFinite)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180
    || latitudeDelta <= 0 || longitudeDelta <= 0 || longitudeDelta > 360) return null;
  return {
    north: Math.min(90, latitude + latitudeDelta / 2),
    south: Math.max(-90, latitude - latitudeDelta / 2),
    // Keep the bounds continuous across the date line for viewportTiles.
    west: longitude - longitudeDelta / 2,
    east: longitude + longitudeDelta / 2,
  };
}
