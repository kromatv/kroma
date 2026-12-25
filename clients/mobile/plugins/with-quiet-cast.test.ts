import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compileModsAsync, withPlugins } from 'expo/config-plugins';
import { afterEach, describe, expect, it } from 'vitest';
import app from '../app.json';
import withQuietCast, { quietCast } from './with-quiet-cast';

const STARTED = [
  '    let options = GCKCastOptions(discoveryCriteria: criteria)',
  '    GCKCastContext.setSharedInstanceWith(options)',
  '',
].join('\n');

const APP_DELEGATE = [
  'internal import Expo',
  'import React',
  '',
  'class AppDelegate: ExpoAppDelegate {',
  '    let delegate = ReactNativeDelegate()',
  '}',
  '',
].join('\n');

const INFO_PLIST = '<plist version="1.0"><dict /></plist>';

describe('quietCast', () => {
  it('turns the diagnostics off before the Cast SDK starts', () => {
    expect(quietCast(STARTED).split('\n')).toEqual([
      '    let options = GCKCastOptions(discoveryCriteria: criteria)',
      '    options.disableAnalyticsLogging = true',
      '    GCKCastContext.setSharedInstanceWith(options)',
      '',
    ]);
  });

  it('changes nothing the second time', () => {
    const once = quietCast(STARTED);

    expect(quietCast(once)).toBe(once);
  });

  it('refuses an AppDelegate where Google Cast does not start', () => {
    expect(() => quietCast(APP_DELEGATE)).toThrow(/list this plugin before/);
  });
});

describe('withQuietCast', () => {
  const roots: string[] = [];

  afterEach(() => {
    roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
  });

  it('runs on what react-native-google-cast wrote when Expo generates the iOS project', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'quiet-cast-'));
    roots.push(root);
    const delegate = path.join(root, 'ios', 'KROMA', 'AppDelegate.swift');
    mkdirSync(path.dirname(delegate), { recursive: true });
    writeFileSync(delegate, APP_DELEGATE);
    writeFileSync(path.join(path.dirname(delegate), 'Info.plist'), INFO_PLIST);
    const kroma = { name: 'KROMA', slug: 'kroma', _internal: { projectRoot: import.meta.dirname } };
    const config = withPlugins(kroma, [withQuietCast, ['react-native-google-cast', {}]]);

    await compileModsAsync(config, { projectRoot: root, platforms: ['ios'] });

    expect(readFileSync(delegate, 'utf8')).toMatch(
      /disableAnalyticsLogging = true\n *GCKCastContext\.setSharedInstanceWith\(options\)/,
    );
  });

  it('comes before react-native-google-cast in the app, whose code it changes', () => {
    const names = app.expo.plugins.map((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin));

    const quiet = names.indexOf('./plugins/with-quiet-cast');

    expect(quiet).toBeGreaterThan(-1);
    expect(quiet).toBeLessThan(names.indexOf('react-native-google-cast'));
  });
});
