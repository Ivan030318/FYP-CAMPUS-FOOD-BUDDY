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
  const window = { ReactNativeWebView: { postMessage: text => messages.push(JSON.parse(text)) } };
  const map = { setView: () => map, on: (event, listener) => { mapListeners[event] = listener; } };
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
    },
  };
  const html = createNearbyMapDocument(2.92, 101.64);
  runInNewContext(html.split('</script><script>')[1].split('</script>')[0], context);
  assert.equal(tileRequests[0].url, 'https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  assert.match(tileRequests[0].options.attribution, /OpenStreetMap contributors/);
  tileListeners.tileload();
  assert.deepEqual(messages[0], { type: 'nearby-map', state: 'ready' });

  const first = { id: 'node/1', name: 'Cafe A', latitude: 2.923, longitude: 101.642 };
  const second = { ...first, id: 'node/2', name: 'Cafe B </script>' };
  runInNewContext(updateMapPlacesScript([first, second]), context);
  assert.equal(markers.length, 2);
  runInNewContext(updateMapPlacesScript([second]), context);
  assert.equal(markers.length, 1);
  assert.equal(markers[0].children[0].textContent, second.name);
  markers[0].children[2].onclick();
  assert.deepEqual(messages[1], { type: 'nearby-place', id: second.id });
  assert.equal(tileRequests.length, 1);
  assert.equal(typeof mapListeners.click, 'function');
});

test('selection messages only accept restaurants the picker knows and valid map pins', () => {
  const selected = [];
  const pins = [];
  const props = {
    latitude: 2.92, longitude: 101.64,
    places: [{ id: 'node/1', name: 'Cafe A', latitude: 2.923, longitude: 101.642 }],
    onSelect: id => selected.push(id),
    onPin: point => pins.push(point),
    onState() {},
  };
  handleMapMessage('{"type":"nearby-place","id":"node/1"}', props);
  handleMapMessage('{"type":"nearby-place","id":"not-in-list"}', props);
  handleMapMessage('{"type":"nearby-pin","latitude":2.92,"longitude":101.64}', props);
  handleMapMessage('{"type":"nearby-pin","latitude":92,"longitude":101.64}', props);
  assert.deepEqual(selected, ['node/1']);
  assert.deepEqual(pins, [{ latitude: 2.92, longitude: 101.64 }]);
});
