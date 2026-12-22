import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { makePinnedPlace, restaurantTap, viewportTiles } from '../src/services/nearbyPlaces.ts';
import { googleMapMode, googlePreviewPage, isPreviewMessageSource, restaurantViewport, supportsGoogleMap } from '../src/services/restaurantMap.ts';
import { restaurantOptions } from '../src/services/mealPlan.ts';

const origin = { latitude: 2.9273, longitude: 101.6411 };
const coordinate = { latitude: 2.928, longitude: 101.642 };

test('native Google Maps is only used when the platform has the SDK and configuration', () => {
  const both = { ios: true, android: true };
  assert.equal(supportsGoogleMap('ios', true, both), false);
  assert.equal(supportsGoogleMap('ios', false, { android: true }), false);
  assert.equal(supportsGoogleMap('ios', false, both), true);
  assert.equal(supportsGoogleMap('android', false, { ios: true }), false);
  assert.equal(supportsGoogleMap('android', true), true);
  assert.equal(supportsGoogleMap('android', false, both), true);
  assert.equal(supportsGoogleMap('web', false, both), false);
});

test('an unlisted Google label supplies a name and point without a Places request', t => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected lookup'); });
  const tap = restaurantTap(origin, { ...coordinate, placeId: 'unneeded' }, '  校园 Cafe  ');
  assert.deepEqual(tap, { mode: 'venue', point: coordinate, name: '校园 Cafe' });
  const first = makePinnedPlace(origin, tap.point, tap.name);
  assert(first.distance > 0 && first.distance < 2000);
  assert.deepEqual(restaurantOptions([first, first]), [{ ...coordinate, name: '校园 Cafe' }]);
  assert.equal(network.mock.callCount(), 0);
});

test('venue taps and manual pins follow the same two-kilometre limit', () => {
  for (const invalid of [null, { ...origin, longitude: NaN }, { ...origin, latitude: 999 },
    { ...origin, longitude: origin.longitude + 360 }, { ...origin, latitude: origin.latitude + 0.02 }]) {
    assert.equal(restaurantTap(origin, invalid, 'Far away'), null);
    assert.equal(makePinnedPlace(origin, invalid, 'Far away'), null);
  }
  assert.equal(restaurantTap(origin, coordinate, '   ').mode, 'manual');
  assert.equal(restaurantTap(origin, coordinate).mode, 'manual');
  assert.equal(restaurantTap(origin, coordinate, 'x'.repeat(120)).name.length, 100);
  assert.equal(makePinnedPlace(origin, coordinate, '   '), null);
});

test('the separate nearby list follows the visible region and handles the date line', () => {
  const region = { ...origin, latitudeDelta: 0.008, longitudeDelta: 0.008 };
  const bounds = restaurantViewport(region);
  assert(bounds.south < origin.latitude && bounds.north > origin.latitude);
  assert(bounds.west < origin.longitude && bounds.east > origin.longitude);
  assert(viewportTiles(origin, bounds).length > 0);
  assert.equal(restaurantViewport({ ...region, latitudeDelta: 0 }), null);
  assert.equal(restaurantViewport({ ...region, longitudeDelta: Infinity }), null);
  const edge = { ...region, longitude: 179.999 };
  assert(viewportTiles(edge, restaurantViewport(edge)).some(tile => tile.x === 0));
});

test('only readiness flags are in the public Expo config, never the two native keys', () => {
  const { getConfig } = createRequire(import.meta.url)('expo/config');
  const keys = ['GOOGLE_MAPS_IOS_API_KEY', 'GOOGLE_MAPS_ANDROID_API_KEY'];
  const previous = keys.map(k => process.env[k]);
  try {
    for (const [ios, android] of [[true, false], [false, true], [false, false], [true, true]]) {
      process.env[keys[0]] = ios ? 'test-ios-map-key' : ' ';
      process.env[keys[1]] = android ? 'test-android-map-key' : '';
      const { exp } = getConfig(process.cwd(), { isPublicConfig: true });
      assert.deepEqual(exp.extra.nativeGoogleMaps, { ios, android });
      assert.doesNotMatch(JSON.stringify(exp), /test-(ios|android)-map-key/);
    }
  } finally {
    keys.forEach((k, i) => {
      if (previous[i] === undefined) delete process.env[k];
      else process.env[k] = previous[i];
    });
  }
});

test('iPhone and Android use Google throughout, with no other map when a key is missing', () => {
  const keys = { ios: true, android: true };
  const url = 'https://preview.example.org/restaurant-map.html';
  for (const os of ['ios', 'android']) {
    assert.equal(googleMapMode(os, false, keys, '', null), 'native');
    assert.equal(googleMapMode(os, false, keys, 'web', url), 'native');
    assert.equal(googleMapMode(os, false, undefined, 'web', url), 'unconfigured');
    assert.equal(googleMapMode(os, true, undefined, 'web', url), 'browser');
  }
  assert.equal(googleMapMode('ios', true, keys, '', url), 'unconfigured');
  assert.equal(googleMapMode('ios', true, keys, 'web', null), 'unconfigured');
  assert.equal(googleMapMode('android', true, undefined, '', null), 'native');
  assert.equal(googleMapMode('web', false, undefined, 'web', null), 'browser');
  assert.equal(googleMapMode('web', false, keys, '', null), 'unconfigured');
});

test('preview validates the loaded page and the Android message origin exactly', () => {
  const page = googlePreviewPage('https://preview.example.org/', false);
  assert.equal(page, 'https://preview.example.org/restaurant-map.html');
  assert.equal(googlePreviewPage('http://192.168.1.10:8081', true), 'http://192.168.1.10:8081/restaurant-map.html');
  assert.equal(googlePreviewPage('http://192.168.1.10:8081', false), null);
  for (const url of ['http://external.example', 'https://user@preview.example.org', 'javascript:open()',
    'https://example.org:90000', 'http://192.168.1.999', 'https://example.org/?key=bad', 'https://example.org/path']) {
    assert.equal(googlePreviewPage(url, true), null);
  }
  assert.equal(isPreviewMessageSource(page, page, false), true);
  assert.equal(isPreviewMessageSource('https://preview.example.org', page, true), true);
  assert.equal(isPreviewMessageSource('https://preview.example.org', page, false), false);
  assert.equal(isPreviewMessageSource('https://preview.example.org.evil.test', page, true), false);
});
