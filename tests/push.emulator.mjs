import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { initializeApp as clientApp, deleteApp as closeClient } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDoc, getFirestore as clientDB, setDoc } from 'firebase/firestore';
import { deliverAlert, setDevice } from '../functions/alerts.mjs';

const port = Number(process.argv[2] ?? '8207');
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const projectId = 'demo-campus-dining';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:' + port;
const app = initializeApp({ projectId });
const db = getFirestore(app);
const student = clientApp({ projectId, apiKey: 'demo', appId: 'demo' });
const client = clientDB(student);
const from = 'pushAmy';
const to = 'pushBen';
connectFirestoreEmulator(client, '127.0.0.1', port, { mockUserToken: { sub: to } });
const installation = 'A'.repeat(20);
const token = 'ExpoPushToken[fake_ben_device_1]';
const device = { uid: to, installation, token };
const path = 'pushDevices/' + installation;
const invite = db.doc('foodBuddyRequests/' + from + '_' + to);
const chat = db.doc('chats/' + from + '_' + to);
const pending = { requester_id: from, recipient_id: to, status: 'pending' };
const sent = [];
const send = async messages => {
  sent.push(...messages);
  return messages.map(() => ({ status: 'ok' }));
};
const start = Date.now() - 60_000;
try {
  await Promise.all([from, to].map(uid => db.doc('users/' + uid).set({ user_id: uid })));
  assert.equal(await setDevice(db, from, device), false);
  assert.equal(await setDevice(db, to, { ...device, token: 'malformed' }), false);
  assert.equal(await setDevice(db, to, device, start), true);
  assert.equal(await setDevice(db, from, { uid: from, installation, token: null }), true);
  assert.equal((await db.doc(path).get()).get('uid'), to);
  await assert.rejects(getDoc(doc(client, path)), { code: 'permission-denied' });
  await assert.rejects(setDoc(doc(client, path), { ...device }), { code: 'permission-denied' });
  console.log('PASS: private registration, authenticated ownership and token validation');

  await invite.set(pending);
  const oldInvite = await invite.get();
  await invite.delete();
  await deliverAlert(db, 'invite', oldInvite, send);
  await invite.set(pending);
  const active = await invite.get();
  await deliverAlert(db, 'invite', oldInvite, send);
  for (const ref of [db.doc('blocks/' + to + '_' + from), db.doc('blocks/' + from + '_' + to),
    db.doc('accountSuspensions/' + from), db.doc('accountSuspensions/' + to)]) {
    await ref.set({ active: true });
    await deliverAlert(db, 'invite', active, send);
    if (ref.id === to) assert.equal(await setDevice(db, to, device), false);
    await ref.delete();
  }
  assert.equal(sent.length, 0);
  await Promise.all([deliverAlert(db, 'invite', active, send), deliverAlert(db, 'invite', active, send)]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, token);
  assert.match(sent[0].body, /invitation/);
  await invite.update({ status: 'accepted' });
  await deliverAlert(db, 'invite', active, send, Date.now() + 130000);
  assert.equal(sent.length, 1);
  console.log('PASS: withdrawn, superseded, blocked, suspended and replayed invitations are skipped');

  await chat.set({ user_ids: [from, to], last_read_at: { [to]: 500 } });
  const makeMessage = async (sender_id, sent_at) => {
    const ref = await chat.collection('messages').add({ chat_id: chat.id, sender_id, sent_at, text_content: 'private content' });
    return ref.get();
  };
  await deliverAlert(db, 'message', await makeMessage(from, 500), send);
  await deliverAlert(db, 'message', await makeMessage('outsider', 600), send);
  await deliverAlert(db, 'message', await makeMessage(to, 650), send);
  const message = await makeMessage(from, 700);
  await deliverAlert(db, 'message', message, send, Date.now() + 301000);
  assert.equal(sent.length, 1);
  await deliverAlert(db, 'message', message, send);
  await deliverAlert(db, 'message', await makeMessage(from, 800), send);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].to, token);
  assert.match(sent[1].body, /message/);
  assert.doesNotMatch(JSON.stringify(sent), /pushAmy|pushBen|private content/);
  console.log('PASS: only the unread recipient is notified, with generic content and a burst limit');

  const now = Date.now();
  const invalid = async () => [{ status: 'error', details: { error: 'DeviceNotRegistered' } }];
  await deliverAlert(db, 'message', await makeMessage(from, 900), invalid, now + 16000);
  assert.equal((await db.doc(path).get()).exists, false);
  await setDevice(db, to, device, start);
  const replacement = 'ExponentPushToken[fake_ben_device_2]';
  await deliverAlert(db, 'message', await makeMessage(from, 1000), async () => {
    await setDevice(db, to, { ...device, token: replacement });
    return invalid();
  }, now + 32000);
  assert.equal((await db.doc(path).get()).get('token'), replacement);
  await setDevice(db, to, { ...device, token: null });
  assert.equal((await db.doc(path).get()).exists, false);
  await deliverAlert(db, 'message', await makeMessage(from, 1100), send, now + 48000);
  await setDevice(db, to, device, start - 31 * 86400000);
  await deliverAlert(db, 'message', await makeMessage(from, 1200), send, now + 64000);
  assert.equal(sent.length, 2);
  console.log('PASS: opt-out, expiry and stale device cleanup with a simulated delivery service');
} finally {
  await Promise.all([closeClient(student), deleteApp(app)]);
}
