import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compileModsAsync } from 'expo/config-plugins';
import { expect, it } from 'vitest';
import withCleartextTraffic from './with-cleartext-traffic';

const MANIFEST = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:name=".MainApplication" />
</manifest>`;

it('lets the Android app reach a server at home over plain http', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'cleartext-'));
  const manifest = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  mkdirSync(path.dirname(manifest), { recursive: true });
  writeFileSync(manifest, MANIFEST);

  await compileModsAsync(withCleartextTraffic({ name: 'KROMA', slug: 'kroma' }), {
    projectRoot: root,
    platforms: ['android'],
  });

  expect(readFileSync(manifest, 'utf8')).toContain('android:usesCleartextTraffic="true"');
});
