import assert from 'node:assert/strict';
import test from 'node:test';
import { nativePortal, portalFromPath, verifyPortal } from '../src/services/accessPortal.ts';

test('web entry paths are distinct and exact', () => {
  assert.equal(portalFromPath('/'), 'student');
  assert.equal(portalFromPath('/restaurant/'), 'restaurant');
  assert.equal(portalFromPath('/admin'), 'admin');
  assert.equal(portalFromPath('/admin/register'), 'student');
  assert.equal(portalFromPath('/other/admin'), 'student');
});

test('Expo Go and installed builds use dedicated links without matching arbitrary URLs', () => {
  for (const role of ['admin', 'restaurant', 'student']) {
    assert.equal(nativePortal('exp://192.168.0.82:8082/--/' + role), role);
    assert.equal(nativePortal('campusfoodbuddy://' + role + '/?test=1'), role);
    assert.equal(nativePortal('campusfoodbuddy:///' + role), role);
  }
  for (const link of [null, undefined, 'exp://localhost:8082', 'https://example.com/admin', 'campusfoodbuddy://admin/register']) {
    assert.equal(nativePortal(link), null);
  }
});

test('all nine combinations of entry and account use server roles, including pending restaurants', async () => {
  const roles = ['student', 'restaurant', 'admin'];
  for (const portal of roles) {
    for (const account of roles) {
      let signedOut = 0;
      const partner = account === 'restaurant' ? { status: 'pending' } : null;
      const result = verifyPortal(portal, async () => account === 'admin', async () => partner, async () => { signedOut++; });
      if (portal === account) {
        assert.deepEqual(await result, { admin: account === 'admin', partner });
        assert.equal(signedOut, 0);
      } else {
        await assert.rejects(result, { code: 'portal/mismatch' });
        assert.equal(signedOut, 1);
      }
    }
  }
});

test('an unavailable role check cannot silently grant a student or admin session', async () => {
  let signedOut = 0;
  const unavailable = async () => { throw new Error('offline'); };
  for (const role of ['student', 'restaurant', 'admin']) {
    await assert.rejects(verifyPortal(role, unavailable, async () => null, async () => { signedOut++; }), /offline/);
    await assert.rejects(verifyPortal(role, async () => false, unavailable, async () => { signedOut++; }), /offline/);
  }
  assert.equal(signedOut, 6);
});
