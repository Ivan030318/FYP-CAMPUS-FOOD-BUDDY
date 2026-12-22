// These collections are server-only. No tokens go in public or private user profiles.
const lifetime = 30 * 24 * 60 * 60 * 1000;
const maxDevices = 5;
const maxAge = 5 * 60 * 1000;
const validToken = token => typeof token === 'string' && /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/.test(token);
const validUid = uid => typeof uid === 'string' && /^[^/]{1,128}$/.test(uid) && uid !== '.' && uid !== '..';

export async function setDevice(db, uid, data, now = Date.now()) {
  if (!validUid(uid) || data?.uid !== uid || typeof data.installation !== 'string'
    || !/^[A-Za-z0-9]{20}$/.test(data.installation) || (data.token !== null && !validToken(data.token))) {
    return false;
  }
  const devices = db.collection('pushDevices');
  const ref = devices.doc(data.installation);
  return db.runTransaction(async tx => {
    const existing = await tx.get(ref);
    if (data.token === null) {
      if (existing.get('uid') === uid) tx.delete(ref);
      return true;
    }
    if (existing.exists && existing.get('uid') !== uid && existing.get('token') !== data.token) return false;
    const [profile, suspension] = await tx.getAll(db.doc('users/' + uid), db.doc('accountSuspensions/' + uid));
    if (!profile.exists || suspension.exists) return false;
    // A reinstall can return the same Expo token. Keep only the current registration.
    const duplicates = await tx.get(devices.where('token', '==', data.token));
    const mine = await tx.get(devices.where('uid', '==', uid));
    const others = mine.docs.filter(d => d.id !== ref.id && d.get('token') !== data.token);
    others.sort((a, b) => b.get('updatedAt') - a.get('updatedAt'));
    for (const d of duplicates.docs) if (d.id !== ref.id) tx.delete(d.ref);
    for (const d of others.slice(maxDevices - 1)) tx.delete(d.ref);
    tx.set(ref, {
      uid, token: data.token, updatedAt: now, expiresAt: new Date(now + lifetime),
      enabledAt: existing.get('uid') === uid ? existing.get('enabledAt') : now,
    });
    return true;
  });
}

function pairFor(kind, event, current) {
  const data = event.data();
  if (kind === 'invite') {
    // A cancelled and re-sent invitation can reuse the same document ID.
    if (!current.exists || current.get('status') !== 'pending'
      || !current.updateTime.isEqual(event.updateTime)) return;
    return [data.requester_id, data.recipient_id];
  }
  const members = current.get('user_ids');
  if (!Array.isArray(members) || members.length !== 2 || !members.includes(data.sender_id)
    || data.chat_id !== current.id || !Number.isFinite(data.sent_at)) return;
  const recipient = members.find(id => id !== data.sender_id);
  if ((current.get('last_read_at')?.[recipient] ?? 0) >= data.sent_at
    || current.get('last_message_time') > data.sent_at) return;
  return [data.sender_id, recipient];
}

export async function deliverAlert(db, kind, event, send, now = Date.now()) {
  if (!event || !['invite', 'message'].includes(kind)) return;
  const created = (kind === 'invite' ? event.updateTime : event.createTime).toMillis();
  if (now - created > maxAge) return;
  const source = kind === 'invite' ? event.ref : event.ref.parent.parent;
  const targets = await db.runTransaction(async tx => {
    const current = await tx.get(source);
    const [from, to] = pairFor(kind, event, current) ?? [];
    if (!validUid(from) || !validUid(to) || from === to) return [];
    const devices = await tx.get(db.collection('pushDevices').where('uid', '==', to).limit(maxDevices));
    const live = devices.docs.filter(d => d.get('expiresAt').toMillis() > now
      && d.get('enabledAt') <= created && validToken(d.get('token')));
    if (!live.length) return [];

    // Claim a short window per sender, recipient and event type before external I/O.
    // Use Firestore creation time, never a client-supplied clock, for replay checks.
    const window = db.doc('pushWindows/' + kind + '_' + from + '_' + to);
    const [last, sender, recipient, ...blocked] = await tx.getAll(window,
      db.doc('users/' + from), db.doc('users/' + to),
      db.doc('blocks/' + from + '_' + to), db.doc('blocks/' + to + '_' + from),
      db.doc('accountSuspensions/' + from), db.doc('accountSuspensions/' + to));
    if (!sender.exists || !recipient.exists || blocked.some(d => d.exists)) return [];
    const interval = kind === 'invite' ? 120_000 : 15_000;
    if (last.exists && (last.get('created') >= created || now - last.get('claimed') < interval)) return [];
    tx.set(window, { created, claimed: now, expiresAt: new Date(now + maxAge * 2) });
    return live;
  });
  if (!targets.length) return;
  const tickets = await send(targets.map(device => ({
    to: device.get('token'), channelId: 'food-buddies', title: 'Campus Food Buddy',
    body: kind === 'invite' ? 'You have a new meal invitation.' : 'You have a new chat message.',
    sound: 'default', ttl: 300,
  })));
  await Promise.all(targets.map(async (device, index) => {
    if (tickets[index]?.details?.error !== 'DeviceNotRegistered') return;
    // A late response must never remove a replacement token or a new account.
    await db.runTransaction(async tx => {
      const latest = await tx.get(device.ref);
      if (latest.exists && latest.updateTime.isEqual(device.updateTime)) tx.delete(device.ref);
    });
  }));
}
