import assert from 'node:assert/strict';
import test from 'node:test';
import { PbfWriter } from 'pbf';
import { createRestaurantSearch, readRestaurantTile, restaurantsNearSpot, viewportTiles } from '../src/services/nearbyPlaces.ts';

const place = (id, latitude, longitude) => ({ id, name: id, latitude, longitude, distance: 0 });
const origin = { latitude: 2.9273, longitude: 101.6411 };
const tile = viewportTiles(origin)[0];

function sampleTile() {
  const writer = new PbfWriter();
  const values = ['restaurant', 'Campus Cafe', 'school', 'Campus hall', 'food_court', 'Food court', '', 'thai;seafood', 'yes', 'only'];
  const longitude = (origin.longitude + 180) / 360 * 16384;
  const latitude = (1 - Math.asinh(Math.tan(origin.latitude * Math.PI / 180)) / Math.PI) / 2 * 16384;
  const x = Math.round((longitude - tile.x) * 4096);
  const y = Math.round((latitude - tile.y) * 4096);
  writer.writeMessage(3, (_, layer) => {
    layer.writeStringField(1, 'pois');
    layer.writeStringField(3, 'amenity');
    layer.writeStringField(3, 'name');
    layer.writeStringField(3, 'cuisine');
    layer.writeStringField(3, 'diet:halal');
    layer.writeStringField(3, 'diet:vegetarian');
    layer.writeVarintField(15, 2);
    for (const value of values) layer.writeMessage(4, (text, output) => output.writeStringField(1, text), value);
    for (const tags of [[0, 0, 1, 1, 2, 7, 3, 8, 4, 9], [0, 2, 1, 3], [0, 4, 1, 5], [0, 0, 1, 6]]) {
      layer.writeMessage(2, (properties, feature) => {
        feature.writePackedVarint(2, properties);
        feature.writeVarintField(3, 1);
        feature.writePackedVarint(4, [9, 2 * x, 2 * y]);
      }, tags);
    }
  }, null);
  return Uint8Array.from(writer.finish()).buffer;
}

test('ranks places closest to the tap and keeps results within the picker radius', () => {
  const origin = { latitude: 0, longitude: 0 };
  const pin = { latitude: 0, longitude: 0.0179 };
  const results = restaurantsNearSpot(origin, pin, [
    place('outside picker radius', 0, 0.0181),
    place('far from tap', 0, 0.0150),
    place('second nearest', 0, 0.0174),
    place('nearest', 0, 0.0178),
  ]);
  assert.deepEqual(results.map(item => item.name), ['nearest', 'second nearest']);
});

test('reads named food venues but not other POIs or unnamed businesses', () => {
  const places = readRestaurantTile(sampleTile(), tile);
  assert.deepEqual(places.map(x => x.name), ['Campus Cafe', 'Food court']);
  assert.equal(places[0].cuisine, 'thai;seafood');
  assert.equal(places[0].halal, 'yes');
  assert.equal(places[0].vegetarian, 'only');
  assert.equal(places[1].halal, undefined);
  assert(places.every(x => Math.abs(x.longitude - origin.longitude) < 0.00001 && Math.abs(x.latitude - origin.latitude) < 0.00001));
});

test('only requests map tiles overlapping the nearby displayed area, including at the dateline', () => {
  assert.deepEqual(viewportTiles(origin, { north: 3.1, south: 3, west: 101.64, east: 101.65 }), []);
  assert(viewportTiles({ latitude: 0, longitude: 179.999 }, { north: 0.001, south: -0.001, west: 179.99, east: 180.005 })
    .some(({ x }) => x === 0));
});

test('loads OSM data once for simultaneous nearby and spot lookups and caches the tile', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /^https:\/\/vector\.openstreetmap\.org\/shortbread_v1\/14\/\d+\/\d+\.mvt$/);
    assert.equal(options.referrerPolicy, 'origin');
    return new Response(sampleTile(), { headers: { 'Cache-Control': 'public,max-age=300' } });
  });
  let persisted;
  const store = { async getItem() { return persisted ?? null; }, async setItem(_key, value) { persisted = value; } };
  const search = createRestaurantSearch(store, false);
  const signal = new AbortController().signal;
  const [nearby, tapped] = await Promise.all([search.nearby(origin, signal), search.atSpot(origin, origin, signal)]);
  assert.deepEqual(nearby.map(x => x.name), ['Campus Cafe', 'Food court']);
  assert.deepEqual(tapped, nearby);
  assert.deepEqual(await createRestaurantSearch(store, false).nearby(origin, signal), nearby);
  assert.equal(fetch.mock.callCount(), 1);
});

test('joint search covers adjacent tiles, retains the radius and ignores cancelled results', async t => {
  const requests = t.mock.method(globalThis, 'fetch', async () => new Response(sampleTile()));
  const storage = { async getItem() { return null; }, async setItem() {} };
  const search = createRestaurantSearch(storage, false);
  const controller = new AbortController();
  const places = await search.forMeal(origin, controller.signal);
  assert.ok(requests.mock.callCount() > 1 && requests.mock.callCount() <= 9);
  assert.ok(places.length && places.every(p => p.distance <= 2000));
  controller.abort();
  assert.deepEqual(await search.forMeal(origin, controller.signal), []);
});
