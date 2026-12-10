import assert from 'node:assert/strict';
import test from 'node:test';
import { getChatKeyboardInset } from '../src/screens/chat/chatKeyboardInset.ts';

test('moves the bottom of the chat to the keyboard with different iPhone header heights', () => {
  const keyboard = { screenY: 532, height: 320 };
  assert.equal(getChatKeyboardInset(93, 759, keyboard), 320);
  assert.equal(getChatKeyboardInset(110, 742, keyboard), 320);
});

test('remeasures as the tab bar hides instead of subtracting a fixed tab height', () => {
  const keyboard = { screenY: 532, height: 320 };
  assert.equal(getChatKeyboardInset(105, 667, keyboard), 240);
  assert.equal(getChatKeyboardInset(105, 747, keyboard), 320);
});

test('moves again when the keyboard changes height without hiding', () => {
  assert.equal(getChatKeyboardInset(105, 747, { screenY: 567, height: 285 }), 285);
  assert.equal(getChatKeyboardInset(105, 747, { screenY: 514, height: 338 }), 338);
});

test('does not leave a gap for a hidden keyboard, floating keyboard or empty frame', () => {
  assert.equal(getChatKeyboardInset(105, 747), 0);
  assert.equal(getChatKeyboardInset(105, 747, { screenY: 852, height: 320 }), 0);
  assert.equal(getChatKeyboardInset(105, 747, { screenY: 410, height: 254 }), 0);
  assert.equal(getChatKeyboardInset(105, 747, { screenY: 0, height: 0 }), 0);
});

test('does not apply keyboard padding a second time to an already resized view', () => {
  assert.equal(getChatKeyboardInset(105, 427, { screenY: 532, height: 320 }), 0);
});
