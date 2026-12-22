// CI only. Generate disposable native projects without credentials or a signing account.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'campus-maps-'));
for (const file of ['assets', 'plugins', 'package.json', 'index.ts']) {
  cpSync(file, join(root, file), { recursive: true });
}
symlinkSync(resolve('node_modules'), join(root, 'node_modules'), 'dir');
const config = JSON.parse(readFileSync('app.json', 'utf8'));
config.expo.ios.bundleIdentifier = 'com.example.campusmaps';
config.expo.android.package = 'com.example.campusmaps';
writeFileSync(join(root, 'app.json'), JSON.stringify(config));
execFileSync(process.execPath, [resolve('node_modules/expo/bin/cli'), 'prebuild', '--no-install', '--platform', 'all'], {
  cwd: root, stdio: 'inherit',
  env: { ...process.env, CI: '1', GOOGLE_MAPS_IOS_API_KEY: 'ci-ios-placeholder', GOOGLE_MAPS_ANDROID_API_KEY: 'ci-android-placeholder' },
});
const read = path => readFileSync(join(root, path), 'utf8');
const delegate = read('ios/CampusFoodBuddy/AppDelegate.swift');
assert.match(read('ios/Podfile'), /react-native-maps\/Google/);
assert.match(delegate, /GMSServices\.provideAPIKey\("ci-ios-placeholder"\)/);
assert.doesNotMatch(delegate, /ci-android-placeholder/);
const manifest = read('android/app/src/main/AndroidManifest.xml');
assert.match(manifest, /com\.google\.android\.geo\.API_KEY/);
assert.match(manifest, /ci-android-placeholder/);
assert.doesNotMatch(manifest, /ci-ios-placeholder/);
console.log('PASS: Google Maps is configured in both native projects with separate SDK keys');
