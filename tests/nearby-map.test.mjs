import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { browserMapMessage, handleMapMessage } from '../src/components/nearbyMapDocument.ts';

const html = readFileSync(new URL('../public/restaurant-map.html', import.meta.url), 'utf8');
const source = html.split('<script>')[1].split('</script>')[0];
const point = { latitude: 2.92, longitude: 101.64 };
const place = { ...point, id: 'cafe', name: 'Tea </script>', selected: true };
const latLng = { lat: () => 2.924, lng: () => 101.641 };
const data = { type: 'restaurant-map', ...point, key: 'fake-key', places: [place] };

function fakePage(native = false) {
  const messages = [], scripts = [], dots = [], listeners = {}, events = {}, details = [];
  const origin = 'https://campus.example';
  const parent = { postMessage: (value, target) => {
    assert.equal(target, origin);
    messages.push(JSON.parse(value));
  } };
  const home = { hidden: true };
  const window = { parent, addEventListener: (key, fn) => { listeners[key] = fn; } };
  if (native) window.ReactNativeWebView = { postMessage: value => messages.push(JSON.parse(value)) };
  const document = {
    addEventListener: (key, fn) => { listeners['document-' + key] = fn; },
    getElementById: id => id === 'home' ? home : {},
    createElement: () => ({
      style: {}, setAttribute(key, value) { this[key] = value; },
      remove() { dots.splice(dots.indexOf(this), 1); },
    }),
    head: { appendChild: node => scripts.push(node) },
  };
  class Map {
    addListener(name, callback) { events[name] = callback; }
    getBounds() { return { getNorthEast: () => latLng, getSouthWest: () => ({ lat: () => 2.91, lng: () => 101.63 }) }; }
    setCenter(center) { events.center = center; }
    setZoom(zoom) { events.zoom = zoom; }
  }
  class OverlayView {
    static preventMapHitsFrom() {}
    setMap(map) { if (map) this.onAdd(); else this.onRemove(); }
    getPanes() { return { overlayMouseTarget: { appendChild: dot => dots.push(dot) } }; }
  }
  class Place {
    constructor({ id }) { this.id = id; }
    async fetchFields({ fields }) {
      details.push([this.id, fields]);
      if (this.id === 'failed') throw new Error('Fake rejection');
      this.displayName = 'Campus Cafe';
      this.location = latLng;
    }
  }
  const google = { maps: { Map, OverlayView, LatLng: class {}, importLibrary: async () => ({ Place }) } };
  runInNewContext(source, { window, document, google, location: { origin } });
  const post = (model, override = {}) => listeners.message({
    source: native ? null : parent, origin, data: JSON.stringify(model), ...override,
  });
  return { window, home, post, messages, scripts, dots, events, details, listeners };
}

test('web only accepts its own parent, renders one Google map, and updates pins without reloading', async () => {
  const page = fakePage();
  page.post(data, { origin: 'https://wrong.example' });
  page.post(data, { source: {} });
  page.post({ ...data, key: '' });
  assert.equal(page.scripts.length, 0);
  page.post(data);
  const url = new URL(page.scripts[0].src);
  assert.equal(url.origin, 'https://maps.googleapis.com');
  assert.equal(url.pathname, '/maps/api/js');
  assert.equal(url.searchParams.get('key'), 'fake-key');
  assert.equal(url.searchParams.has('libraries'), false);
  page.window.startRestaurantMap();
  page.events.idle();
  assert.deepEqual(page.messages[0], { type: 'nearby-map', state: 'ready' });
  assert.deepEqual(page.messages[1], { type: 'nearby-viewport', north: 2.924, south: 2.91, east: 101.641, west: 101.63 });
  assert.equal(page.dots[1]['aria-label'], place.name);
  page.dots[1].onclick();
  assert.deepEqual(page.messages.at(-1), { type: 'nearby-place', id: place.id });
  page.post({ ...data, places: [], preview: point });
  assert.equal(page.scripts.length, 1);
  assert.equal(page.dots.length, 2);
  page.home.onclick();
  assert.equal(page.events.zoom, 16);
  await page.events.click({ latLng, placeId: 'coffee', stop() {} });
  assert.deepEqual(page.messages.at(-1), { type: 'nearby-pin', latitude: 2.924, longitude: 101.641 });
  assert.equal(page.details.length, 0);
  page.window.gm_authFailure();
  page.events.idle();
  assert.equal(page.messages.at(-1).state, 'unavailable');
});

test('both Expo Go message paths accept taps, default to manual naming and ignore stale lookups', async () => {
  for (const channel of ['message', 'document-message']) {
    const p = fakePage(true);
    p.listeners[channel]({ data: JSON.stringify(data), source: null });
    assert.equal(p.scripts.length, 1);
    p.window.startRestaurantMap();
    await p.events.click({ latLng, placeId: 'coffee', stop() {} });
    assert.equal(p.details.length, 0);
    p.post({ ...data, placeDetails: true });
    await p.events.click({ latLng, placeId: 'coffee', stop() {} });
    assert.equal(p.messages.at(-1).name, 'Campus Cafe');
    assert.deepEqual(p.details[0][1].join(','), 'displayName,location');
    await p.events.click({ latLng, placeId: 'failed', stop() {} });
    assert.equal(p.messages.at(-1).name, undefined);
    const before = p.messages.length;
    const slow = p.events.click({ latLng, placeId: 'stale', stop() {} });
    await p.events.click({ latLng });
    await slow;
    assert.equal(p.messages.length, before + 1);
    assert.equal(p.messages.at(-1).name, undefined);
  }
});

test('the app sends only map data and accepts valid points and known marker IDs', () => {
  const pins = [], views = [];
  const props = {
    ...point, privateData: 'private', places: [{ ...place, other: 'private' }],
    onPin: (coord, name) => pins.push({ coord, name }),
    onState() {}, onViewport: view => views.push(view),
  };
  const outgoing = browserMapMessage(props);
  assert(!outgoing.includes('private'));
  assert.equal(JSON.parse(outgoing).places.length, 1);
  for (const event of [
    { type: 'nearby-place', id: 'cafe', name: 'ignore' }, { type: 'nearby-place', id: 'other' },
    { type: 'nearby-pin', ...point, name: 'Cafe' }, { type: 'nearby-pin', ...point, latitude: 195 },
    { type: 'nearby-viewport', north: 3, south: 2, east: 102, west: 101 },
    { type: 'nearby-viewport', north: 96, south: 2, east: 102, west: 101 },
  ]) handleMapMessage(JSON.stringify(event), props);
  handleMapMessage('broken', props);
  assert.deepEqual(pins, [{ coord: point, name: place.name }, { coord: point, name: 'Cafe' }]);
  assert.deepEqual(views, [{ north: 3, south: 2, east: 102, west: 101 }]);
});
