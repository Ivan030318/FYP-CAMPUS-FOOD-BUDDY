import assert from 'node:assert/strict';
import test from 'node:test';
import { ARRIVAL_FRESH_MS, classifyArrival, getBuddyArrival } from '../src/services/arrivalStatus.ts';

const venue = { latitude: 2.9273, longitude: 101.6411 };
const gps = (northMeters, accuracy) => ({ ...venue, latitude: venue.latitude + northMeters / 111_195, accuracy });

test('uses proximity to the agreed restaurant and accounts for GPS accuracy', () => {
  assert.equal(classifyArrival(venue, gps(50, 20)), 'nearby');
  assert.equal(classifyArrival(venue, gps(250, 20)), 'away');
  assert.equal(classifyArrival(venue, gps(153, 15)), 'uncertain');
  assert.equal(classifyArrival(venue, gps(10, 120)), 'uncertain');
  assert.equal(classifyArrival(venue, gps(10, null)), 'uncertain');
});

test('never treats expired, offline or wrong-restaurant data as a live arrival', () => {
  const now = 100_000;
  const entry = { venueId: 'restaurant-a', status: 'nearby', observedAt: now - 1000, updatedAt: now };
  assert.equal(getBuddyArrival('restaurant-a', entry, true, now), 'nearby');
  assert.equal(getBuddyArrival('restaurant-a', { ...entry, status: 'away' }, true, now), 'away');
  assert.equal(getBuddyArrival('restaurant-a', { ...entry, status: 'uncertain' }, true, now), 'uncertain');
  assert.equal(getBuddyArrival('restaurant-a', { ...entry, observedAt: now - ARRIVAL_FRESH_MS }, true, now), 'unavailable');
  assert.equal(getBuddyArrival('restaurant-a', { ...entry, updatedAt: now - ARRIVAL_FRESH_MS }, true, now), 'unavailable');
  assert.equal(getBuddyArrival('restaurant-a', entry, false, now), 'unavailable');
  assert.equal(getBuddyArrival('restaurant-b', entry, true, now), 'not_sharing');
  assert.equal(getBuddyArrival('restaurant-a', null, true, now), 'not_sharing');
});
