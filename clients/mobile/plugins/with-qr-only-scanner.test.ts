import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compileModsAsync, withPlugins } from 'expo/config-plugins';
import { afterEach, describe, expect, it } from 'vitest';
import app from '../app.json';
import withQrOnlyScanner from './with-qr-only-scanner';

const GENERATED = {
  'ios/KROMA/AppDelegate.swift': '',
  'ios/KROMA/Info.plist': '<plist><dict /></plist>',
  'ios/Podfile.properties.json': '{}',
  'android/gradle.properties': 'android.useAndroidX=true\n',
  'android/app/src/main/AndroidManifest.xml':
    '<manifest><application android:name=".MainApplication" /></manifest>',
};

describe('withQrOnlyScanner', () => {
  const roots: string[] = [];

  afterEach(() => {
    roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
  });

  async function generated(platform: 'ios' | 'android') {
    const root = mkdtempSync(path.join(tmpdir(), 'qr-only-'));
    roots.push(root);
    for (const [file, text] of Object.entries(GENERATED)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    }
    const kroma = { name: 'KROMA', slug: 'kroma', _internal: { projectRoot: import.meta.dirname } };
    const config = withPlugins(kroma, [withQrOnlyScanner, ['expo-camera', {}]]);
    await compileModsAsync(config, { projectRoot: root, platforms: [platform] });
    return (file: keyof typeof GENERATED) => readFileSync(path.join(root, file), 'utf8');
  }

  it('leaves ZXing out of the iPhone project after expo-camera has asked for it', async () => {
    const read = await generated('ios');

    expect(JSON.parse(read('ios/Podfile.properties.json'))).toEqual({
      'expo.camera.barcode-scanner-enabled': 'false',
    });
  });

  it('keeps the scanner of the Android app', async () => {
    const read = await generated('android');

    expect(read('android/gradle.properties')).not.toContain('barcode-scanner-enabled');
  });

  it('comes before expo-camera in the app, whose choice it changes', () => {
    const names = app.expo.plugins.map((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin));

    const qrOnly = names.indexOf('./plugins/with-qr-only-scanner');

    expect(qrOnly).toBeGreaterThan(-1);
    expect(qrOnly).toBeLessThan(names.indexOf('expo-camera'));
  });
});
