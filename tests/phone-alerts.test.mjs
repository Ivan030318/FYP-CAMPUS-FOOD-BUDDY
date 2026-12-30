import assert from 'node:assert/strict';
import test from 'node:test';
import { createAlertPreferences } from '../src/services/phoneAlertPreferences.ts';

function phone() {
  const store = new Map();
  const prompts = [];
  const saved = [];
  const deps = {
    read: async uid => store.get(uid) ?? null,
    write: async (uid, record) => { if (record) store.set(uid, record); else store.delete(uid); },
    newId: () => 'test-installation',
    permission: async prompt => { prompts.push(prompt); return true; },
    getToken: async () => 'device-token',
    save: async (...args) => { saved.push(args); },
  };
  return { deps, store, prompts, saved, update: createAlertPreferences(deps) };
}

test('only a manual opt-in asks for permission, including on a shared phone', async () => {
  const { update, prompts, saved, store } = phone();
  assert.equal(await update('amy', 'refresh'), 'off');
  assert.equal(await update('amy', 'disable'), 'off');
  assert.deepEqual(prompts, []);
  const enabling = update('amy', 'enable');
  const resume = update('amy', 'refresh');
  assert.deepEqual(await Promise.all([enabling, resume]), ['on', 'on']);
  assert.equal(await update('ben', 'refresh'), 'off');
  assert.deepEqual(prompts, [true, false]);
  assert.deepEqual(saved, [['amy', 'test-installation', 'device-token']]);
  assert(!JSON.stringify(store.get('amy')).includes('device-token'));
  store.get('amy').updatedAt = 0;
  assert.equal(await update('amy', 'refresh'), 'on');
  assert.equal(saved.length, 2);
  assert.equal(prompts.at(-1), false);
});

test('denied permission never registers a phone, revoking permission removes it', async () => {
  const { update, deps, saved, store } = phone();
  deps.permission = async () => false;
  assert.equal(await update('amy', 'enable'), 'blocked');
  assert.deepEqual(saved, []);
  deps.permission = async () => true;
  await update('amy', 'enable');
  deps.permission = async () => false;
  assert.equal(await update('amy', 'refresh'), 'blocked');
  assert.equal(saved.at(-1)[2], null);
  assert.equal(store.size, 0);
});

test('offline opt-out stays pending and retries removal without asking for permission', async () => {
  const { update, deps, prompts, store, saved } = phone();
  await update('amy', 'enable');
  const save = deps.save;
  deps.save = async () => { throw new Error('offline'); };
  assert.equal(await update('amy', 'disable'), 'pending');
  assert.equal(store.get('amy').enabled, false);
  assert.equal(await update('ben', 'refresh'), 'off');
  deps.save = save;
  assert.equal(await update('amy', 'refresh'), 'off');
  assert.equal(store.size, 0);
  assert.deepEqual(prompts, [true]);
  assert.equal(saved.at(-1)[2], null);
});

test('an interrupted initial registration is cleaned up on the next launch', async () => {
  const { update, deps, store, saved } = phone();
  const save = deps.save;
  deps.save = async () => { throw new Error('timeout'); };
  await assert.rejects(update('amy', 'enable'), /timeout/);
  assert.equal(store.get('amy').enabled, false);
  deps.save = save;
  assert.equal(await update('amy', 'refresh'), 'off');
  assert.deepEqual(saved, [['amy', 'test-installation', null]]);
});
