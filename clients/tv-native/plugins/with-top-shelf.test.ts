import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExportedConfig, Mod, XcodeProject } from 'expo/config-plugins';
import { IOSConfig } from 'expo/config-plugins';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import withTopShelf from './with-top-shelf';

const APP = readFileSync(join(__dirname, 'fixtures', 'app.pbxproj'), 'utf8');
const SHELF = 'KromaTopShelf';
const KROMA: ExportedConfig = {
  name: 'KROMA',
  slug: 'kroma-tv',
  version: '1.2.3',
  ios: { bundleIdentifier: 'tv.kroma.app', buildNumber: '42' },
};
const Configuration = z.object({ buildSettings: z.record(z.string(), z.unknown()) });
const Target = z.object({ name: z.string() });
const roots: string[] = [];

function generated(project = APP): string {
  const root = mkdtempSync(join(tmpdir(), 'kroma-shelf-'));
  roots.push(root);
  mkdirSync(join(root, 'ios', 'KROMA.xcodeproj'), { recursive: true });
  writeFileSync(join(root, 'ios', 'KROMA.xcodeproj', 'project.pbxproj'), project);
  return root;
}

async function run<T>(mod: Mod<T> | undefined, config: ExportedConfig, given: [string, T]) {
  const [root, modResults] = given;
  const modRequest = {
    projectRoot: join(__dirname, '..'),
    platformProjectRoot: join(root, 'ios'),
    platform: 'ios' as const,
    modName: 'test',
    introspect: false,
    ignoreExistingNativeFiles: false,
  };
  const done = await mod?.({ ...config, modRawConfig: config, modRequest, modResults });
  return done?.modResults;
}

async function prebuild(root: string, config = KROMA) {
  const shelved: ExportedConfig = withTopShelf(structuredClone(config));
  const { dangerous, entitlements, xcodeproj } = shelved.mods?.ios ?? {};
  await run(dangerous, shelved, [root, null]);
  const entitled = await run(entitlements, shelved, [root, {}]);
  const project = await run(xcodeproj, shelved, [root, IOSConfig.XcodeUtils.getPbxproj(root)]);
  if (!project) {
    throw new Error('the plugin left the Xcode project alone');
  }
  return { project, entitled };
}

const targetsOf = (project: XcodeProject): string[] =>
  Object.values(project.pbxNativeTargetSection()).flatMap(
    (target) => Target.safeParse(target).data?.name.replaceAll('"', '') ?? [],
  );

function settingsOf(project: XcodeProject, product: string): Record<string, unknown>[] {
  return Object.values(project.pbxXCBuildConfigurationSection()).flatMap((entry) => {
    const settings = Configuration.safeParse(entry).data?.buildSettings;
    return settings?.PRODUCT_NAME === product ? [settings] : [];
  });
}

const shelfFile = (root: string, name: string): string =>
  readFileSync(join(root, 'ios', SHELF, name), 'utf8');

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('the Top Shelf Expo plugin', () => {
  it('adds the shelf beside the app, for the tvOS the app is built for', async () => {
    const { project } = await prebuild(generated());

    expect(targetsOf(project)).toEqual(['KROMA', SHELF]);
    const shelf = settingsOf(project, `"${SHELF}"`);
    expect(shelf).toHaveLength(2);
    for (const settings of shelf) {
      expect(settings).toMatchObject({
        PRODUCT_BUNDLE_IDENTIFIER: '"tv.kroma.app.TopShelf"',
        SDKROOT: 'appletvos',
        TVOS_DEPLOYMENT_TARGET: '18.2',
        APPLICATION_EXTENSION_API_ONLY: 'YES',
        CODE_SIGN_ENTITLEMENTS: `${SHELF}/${SHELF}.entitlements`,
      });
    }
  });

  it('leaves the settings of the app alone', async () => {
    const { project } = await prebuild(generated());

    for (const settings of settingsOf(project, 'KROMA')) {
      expect(settings).toEqual({
        PRODUCT_BUNDLE_IDENTIFIER: 'tv.kroma.app',
        PRODUCT_NAME: 'KROMA',
      });
    }
  });

  it('asks for tvOS 17 when the app names no version', async () => {
    const root = generated(APP.replaceAll('TVOS_DEPLOYMENT_TARGET = 18.2;', ''));

    const { project } = await prebuild(root);

    const [settings] = settingsOf(project, `"${SHELF}"`);
    expect(settings?.TVOS_DEPLOYMENT_TARGET).toBe('17.0');
  });

  it('compiles the provider with the version and the build of the app', async () => {
    const root = generated();

    const { project } = await prebuild(root);

    expect(project.writeSync()).toContain(`${SHELF}/ContentProvider.swift`);
    expect(shelfFile(root, 'ContentProvider.swift')).toContain('ContentProvider');
    const plist = shelfFile(root, `${SHELF}-Info.plist`);
    expect(plist).toContain('<key>CFBundleShortVersionString</key><string>1.2.3</string>');
    expect(plist).toContain('<key>CFBundleVersion</key><string>42</string>');
  });

  it('gives the app and the shelf one mailbox', async () => {
    const root = generated();

    const { entitled } = await prebuild(root);

    expect(entitled).toEqual({ 'com.apple.security.application-groups': ['group.tv.kroma'] });
    expect(shelfFile(root, `${SHELF}.entitlements`)).toContain('<string>group.tv.kroma</string>');
  });

  it('adds the shelf once when prebuild runs again', async () => {
    const { project } = await prebuild(generated());

    const again = await prebuild(generated(project.writeSync()));

    expect(targetsOf(again.project)).toEqual(['KROMA', SHELF]);
  });

  it('refuses a config with no bundle id', async () => {
    const bare = { name: 'KROMA', slug: 'kroma-tv' };

    await expect(prebuild(generated(), bare)).rejects.toThrow('no ios.bundleIdentifier');
  });
});
