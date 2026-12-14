import assert from 'node:assert/strict';
import test from 'node:test';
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
