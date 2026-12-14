import assert from 'node:assert/strict';
import test from 'node:test';
import { buddyDeck } from '../src/screens/matches/buddyDeck.ts';
import { swipeDecision } from '../src/screens/matches/swipeDecision.ts';

test('swiping left skips, swiping right invites', () => {
  assert.equal(swipeDecision(360, -100, 8, 0), -1);
  assert.equal(swipeDecision(360, 100, -10, 0), 1);
});

test('brief touches, vertical scrolls and diagonal ties do not choose a buddy', () => {
  assert.equal(swipeDecision(360, 22, 0, 2), 0);
  assert.equal(swipeDecision(360, 125, -168, 1), 0);
  assert.equal(swipeDecision(360, -120, 120, -1), 0);
  assert.equal(swipeDecision(0, 120, 0, 0), 0);
});

test('a deliberate flick commits only in its direction of travel', () => {
  assert.equal(swipeDecision(360, 67, 3, 0.8), 1);
  assert.equal(swipeDecision(360, -67, 3, -0.8), -1);
  assert.equal(swipeDecision(360, 67, 3, 0.2), 0);
  assert.equal(swipeDecision(360, 140, 3, -1), 0);
  assert.equal(swipeDecision(360, -140, 3, 1), 0);
});

test('distance respects card width and stays usable at both extremes', () => {
  assert.equal(swipeDecision(200, 63, 0, 0), 0);
  assert.equal(swipeDecision(280, 73, 0, 0), 1);
  assert.equal(swipeDecision(440, 73, 0, 0), 0);
  assert.equal(swipeDecision(600, -116, 0, 0), -1);
});

const matches = ['a', 'b', 'c'].map(user_id => ({ profile: { user_id } }));

test('the final skipped buddy can be restored without clearing the entire deck', () => {
  const skipped = ['b', 'a', 'c'];
  const deck = buddyDeck(matches, skipped);
  assert.equal(deck.items.length, 0);
  assert.equal(deck.lastSkipped, 'c');
  const restored = buddyDeck(matches, skipped.slice(0, -1), deck.lastSkipped);
  assert.deepEqual(restored.items, [matches[2]]);
  assert.equal(restored.lastSkipped, 'a');
});

test('undo and review apply to the current filters and preserve other skipped IDs', () => {
  const skipped = ['b', 'other', 'c', 'unavailable'];
  const deck = buddyDeck(matches, skipped);
  assert.equal(deck.lastSkipped, 'c');
  assert.equal(deck.skippedCount, 2);
  assert.deepEqual(deck.review(), ['other', 'unavailable']);
  assert.deepEqual(buddyDeck(matches, deck.review()).items, matches);
  assert.equal(buddyDeck([], skipped).lastSkipped, undefined);
});

test('an undone buddy comes first without reviving a filtered or unavailable profile', () => {
  assert.deepEqual(buddyDeck(matches, [], 'c').items, [matches[2], matches[0], matches[1]]);
  assert.deepEqual(buddyDeck(matches, ['a'], 'unavailable').items, matches.slice(1));
  assert.deepEqual(buddyDeck(matches, ['b'], 'b').items, [matches[0], matches[2]]);
});
