import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compileModsAsync } from 'expo/config-plugins';
import { afterEach, describe, expect, it } from 'vitest';
import withPodPins, { pinnedPodfile } from './with-pod-pins';

const PODFILE = [
  "target 'KROMA' do",
  '  use_expo_modules!',
  '  config = use_native_modules!',
  'end',
  '',
].join('\n');

describe('pinnedPodfile', () => {
  it('pins the Google Cast SDK below the release that cannot read our build numbers', () => {
    expect(pinnedPodfile(PODFILE)).toContain("  pod 'google-cast-sdk', '4.8.4'\n");
  });

  it('keeps the MMKV pins', () => {
    const podfile = pinnedPodfile(PODFILE);

    expect(podfile).toContain("  pod 'MMKV', '2.4.0'\n");
    expect(podfile).toContain("  pod 'MMKVCore', '2.4.0'\n");
  });

  it('declares the pins inside the app target, before the Expo modules', () => {
    const lines = pinnedPodfile(PODFILE).split('\n');

    expect(lines[0]).toBe("target 'KROMA' do");
    expect(lines.indexOf("  pod 'google-cast-sdk', '4.8.4'")).toBeLessThan(
      lines.indexOf('  use_expo_modules!'),
    );
  });

  it('changes nothing when the Podfile is already pinned', () => {
    const once = pinnedPodfile(PODFILE);

    expect(pinnedPodfile(once)).toBe(once);
  });

  it('refuses a Podfile template it does not recognise', () => {
    expect(() => pinnedPodfile("target 'KROMA' do\nend\n")).toThrow(
      /could not find the Podfile anchor/,
    );
  });
});

describe('withPodPins', () => {
  const roots: string[] = [];

  afterEach(() => {
    roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
  });

  it('pins the Podfile when Expo generates the iOS project', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'pod-pins-'));
    roots.push(root);
    mkdirSync(path.join(root, 'ios'));
    writeFileSync(path.join(root, 'ios', 'Podfile'), PODFILE);

    await compileModsAsync(withPodPins({ name: 'KROMA', slug: 'kroma' }), {
      projectRoot: root,
      platforms: ['ios'],
    });

    expect(readFileSync(path.join(root, 'ios', 'Podfile'), 'utf8')).toBe(pinnedPodfile(PODFILE));
  });
});
