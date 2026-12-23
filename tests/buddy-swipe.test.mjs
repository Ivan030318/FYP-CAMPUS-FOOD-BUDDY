import assert from 'node:assert/strict';
import test from 'node:test';
import { buddyDeck, skipKey } from '../src/screens/matches/buddyDeck.ts';
import { swipeDecision, swipeReadyAt, swipeThreshold } from '../src/screens/matches/swipeDecision.ts';

test('swiping left skips, swiping right invites', () => {
  assert.equal(swipeDecision(360, -100, 8, 0), -1);
  assert.equal(swipeDecision(360, 100, -10, 0), 1);
});

test('brief touches, vertical scrolls and diagonal ties do not choose a buddy', () => {
  assert.equal(swipeDecision(360, 22, 0, 2000), 0);
  assert.equal(swipeDecision(360, 125, -168, 1000), 0);
  assert.equal(swipeDecision(360, -120, 120, -1000), 0);
  assert.equal(swipeDecision(0, 120, 0, 0), 0);
});

test('a short, deliberate flick needs both travel and speed in the chosen direction', () => {
  for (const sign of [-1, 1]) {
    assert.equal(swipeDecision(360, 23 * sign, 3, 1800 * sign), 0);
    assert.equal(swipeDecision(360, 24 * sign, 3, 500 * sign), sign);
    assert.equal(swipeDecision(360, 24 * sign, 3, 499 * sign), 0);
    assert.equal(swipeDecision(360, 24 * sign, 3, -800 * sign), 0);
    assert.equal(swipeDecision(360, 140 * sign, 3, -1000 * sign), 0);
  }
});

test('a slow swipe commits when the cue is fully visible, including on narrow and wide cards', () => {
  for (const [width, threshold] of [[200, 30], [280, 30], [308, 31], [360, 36], [440, 40], [600, 40]]) {
    assert.equal(swipeThreshold(width), threshold);
    assert.equal(swipeDecision(width, threshold - 1, 5, 0), 0);
    assert.equal(swipeDecision(width, threshold, -12, 0), 1);
    assert.equal(swipeDecision(width, -threshold, 12, 0), -1);
  }
});

test('the check mark survives a pause and small release jitter in either direction', () => {
  for (const sign of [-1, 1]) {
    const flick = swipeReadyAt(308, 24 * sign, 2, 650 * sign);
    assert.equal(swipeDecision(308, 24 * sign, 2, 0, flick), sign);
    assert.equal(swipeDecision(308, 22 * sign, 2, 0, flick), sign);
    const slow = swipeReadyAt(308, 32 * sign, 2, 0);
    assert.equal(swipeDecision(308, 29 * sign, 2, 0, slow), sign);
    assert.equal(swipeDecision(308, 29 * sign, 2, 0), 0);
  }
});

test('dragging back, reversing or scrolling vertically cancels an armed swipe', () => {
  for (const sign of [-1, 1]) {
    let peak = swipeReadyAt(308, 26 * sign, 3, 700 * sign);
    peak = swipeReadyAt(308, 29 * sign, 3, 0, peak);
    assert.equal(swipeDecision(308, -26 * sign, 0, 0, peak), 0);
    assert.equal(swipeDecision(308, 27 * sign, 30, 0, peak), 0);
    assert.equal(swipeDecision(308, 28 * sign, 3, -800 * sign, peak), 0);
    for (const distance of [28, 27, 26]) {
      peak = swipeReadyAt(308, distance * sign, 3, -50 * sign, peak);
      assert.equal(peak, 29 * sign);
    }
    assert.equal(swipeDecision(308, 25 * sign, 3, -50 * sign, peak), 0);
  }
});

const matches = ['a', 'b', 'c'].map(user_id => ({ profile: { user_id } }));

test('Skipped shows eligible people once, most recent first, and respects renewed visibility', () => {
  const again = { profile: { user_id: 'b', discover_again_at: 25 } };
  const pool = [matches[0], again, matches[2]];
  const history = ['a', 'b', 'c', 'missing', 'a'];
  const deck = buddyDeck(pool, history);
  assert.deepEqual(deck.skippedItems, [matches[0], matches[2]]);
  assert.equal(deck.lastSkipped, 'a');
  assert.deepEqual(deck.items, [again]);
  assert.deepEqual(deck.review(), ['b', 'missing']);
  const newHistory = [...history, skipKey(again)];
  assert.equal(buddyDeck(pool, newHistory).skippedItems[0], again);
});

test('a new opt-in resurfaces only that buddy and respects a subsequent skip', () => {
  const again = { profile: { user_id: 'a', discover_again_at: 100 } };
  const skips = ['a', 'b'];
  assert.deepEqual(buddyDeck([again, matches[1]], skips).items, [again]);
  skips.push(skipKey(again));
  assert.deepEqual(buddyDeck([again, matches[1]], skips).items, []);
  assert.deepEqual(buddyDeck([again], skips).review(), ['a', 'b']);
});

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
