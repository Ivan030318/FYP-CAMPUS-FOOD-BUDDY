import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { createNearbyMapDocument, handleMapMessage, updateMapPlacesScript } from '../src/components/nearbyMapDocument.ts';

test('loads the official OpenStreetMap tiles and adds restaurant pins without reloading the map', () => {
  const messages = [];
  const tileListeners = {};
  const mapListeners = {};
  const markers = [];
  const tileRequests = [];
  const views = [];
  const recenter = { hidden: true };
  let closed = 0;
  const window = { ReactNativeWebView: { postMessage: text => messages.push(JSON.parse(text)) } };
  const map = {
    setView: (center, zoom) => { views.push({ center: [...center], zoom }); return map; },
    on: (event, listener) => { mapListeners[event] = listener; },
    closePopup: () => { closed++; },
    getBounds: () => ({ getNorth: () => 3, getSouth: () => 2, getEast: () => 102, getWest: () => 101 }),
  };
  const group = { addTo: () => group, clearLayers: () => { markers.length = 0; } };
  const leaf = {
    map: () => map,
    tileLayer: (url, options) => {
      tileRequests.push({ url, options });
      return { addTo() {}, on: (event, listener) => { tileListeners[event] = listener; } };
    },
    circleMarker: () => ({
      addTo(layer) {
        return { bindPopup: popup => { if (layer === group) markers.push(popup); } };
      },
    }),
    layerGroup: () => group,
  };
  window.L = leaf;
  const context = {
    window, L: leaf, setTimeout: () => 0, clearTimeout() {},
    document: {
      createElement: () => ({ children: [], appendChild(child) { this.children.push(child); } }),
      getElementById: id => id === 'map-recenter' ? recenter : null,
    },
  };
  const html = createNearbyMapDocument(2.92, 101.64);
  runInNewContext(html.split('</script><script>')[1].split('</script>')[0], context);
  assert.equal(tileRequests[0].url, 'https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  assert.match(tileRequests[0].options.attribution, /OpenStreetMap contributors/);
  assert.equal(recenter.hidden, true);
  tileListeners.tileload();
  assert.deepEqual(messages[0], { type: 'nearby-map', state: 'ready' });
  assert.deepEqual(messages[1], { type: 'nearby-viewport', north: 3, south: 2, east: 102, west: 101 });
  assert.equal(recenter.hidden, false);
  map.setView([3, 102], 18);
  recenter.onclick();
  assert.deepEqual(views.at(-1), views[0]);
  assert.deepEqual(views.at(-1), { center: [2.92, 101.64], zoom: 16 });
  assert.equal(closed, 1);
  assert.equal(messages.length, 2);
  mapListeners.moveend();
  assert.deepEqual(messages[2], messages[1]);

  const first = { id: 'node/1', name: 'Cafe A', latitude: 2.923, longitude: 101.642 };
  const second = { ...first, id: 'node/2', name: 'Cafe B </script>' };
  runInNewContext(updateMapPlacesScript([first, second]), context);
  assert.equal(markers.length, 2);
  runInNewContext(updateMapPlacesScript([second]), context);
  assert.equal(markers.length, 1);
  assert.equal(markers[0].children[0].textContent, second.name);
  assert.equal(markers[0].children[2].textContent, 'Choose restaurant');
  markers[0].children[2].onclick();
  assert.deepEqual(messages[3], { type: 'nearby-place', id: second.id });
  assert.equal(tileRequests.length, 1);
  mapListeners.click({ latlng: { wrap: () => ({ lat: 2.923, lng: 101.642 }) } });
  assert.deepEqual(messages[4], { type: 'nearby-pin', latitude: 2.923, longitude: 101.642 });
  runInNewContext(updateMapPlacesScript([{ ...first, selected: false }, { ...second, selected: true }]), context);
  assert.deepEqual(markers.map(popup => popup.children[2].textContent), ['Add to options', 'Remove from options']);
});

test('selection messages only accept restaurants the picker knows and valid map pins', () => {
  const selected = [];
  const pins = [];
  const views = [];
  const props = {
    latitude: 2.92, longitude: 101.64,
    places: [{ id: 'node/1', name: 'Cafe A', latitude: 2.923, longitude: 101.642 }],
    onSelect: id => selected.push(id),
    onPin: point => pins.push(point),
    onState() {},
    onViewport: viewport => views.push(viewport),
  };
  handleMapMessage('{"type":"nearby-place","id":"node/1"}', props);
  handleMapMessage('{"type":"nearby-place","id":"not-in-list"}', props);
  handleMapMessage('{"type":"nearby-pin","latitude":2.92,"longitude":101.64}', props);
  handleMapMessage('{"type":"nearby-pin","latitude":92,"longitude":101.64}', props);
  handleMapMessage('{"type":"nearby-viewport","north":3,"south":2,"east":102,"west":101}', props);
  handleMapMessage('{"type":"nearby-viewport","north":92,"south":2,"east":102,"west":101}', props);
  assert.deepEqual(selected, ['node/1']);
  assert.deepEqual(pins, [{ latitude: 2.92, longitude: 101.64 }]);
  assert.deepEqual(views, [{ north: 3, south: 2, east: 102, west: 101 }]);
});
