import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExportedConfig, XcodeProject } from 'expo/config-plugins';
import { IOSConfig } from 'expo/config-plugins';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { SERVICE_TARGET, withNotificationService } from './with-notification-service';

const FIXTURE = join(__dirname, 'fixtures', 'app.pbxproj');
const Named = z.object({ name: z.string() });
const Settings = z.object({ buildSettings: z.record(z.string(), z.unknown()) });
const roots: string[] = [];

const baseConfig = {
  name: 'KROMA',
  slug: 'kroma',
  version: '1.2.3',
  ios: { bundleIdentifier: 'tv.kroma.app', buildNumber: '42' },
} satisfies ExportedConfig;

function xcodeApp(): string {
  const root = mkdtempSync(join(tmpdir(), 'kroma-nse-'));
  roots.push(root);
  mkdirSync(join(root, 'ios', 'KROMA.xcodeproj'), { recursive: true });
  copyFileSync(FIXTURE, join(root, 'ios', 'KROMA.xcodeproj', 'project.pbxproj'));
  return root;
}

function modRequest(root: string, modName: string) {
  return {
    projectRoot: root,
    platformProjectRoot: join(root, 'ios'),
    platform: 'ios' as const,
    projectName: 'KROMA',
    modName,
    introspect: false,
    ignoreExistingNativeFiles: false,
  };
}

function registered<T>(mod: T | undefined): T {
  if (!mod) {
    throw new Error('an iOS mod was not registered');
  }
  return mod;
}

async function appEntitlements(root: string): Promise<Record<string, unknown>> {
  const withService: ExportedConfig = withNotificationService(structuredClone(baseConfig));
  const { modResults } = await registered(withService.mods?.ios?.entitlements)({
    ...withService,
    modRawConfig: withService,
    modRequest: modRequest(root, 'entitlements'),
    modResults: {},
  });
  return modResults;
}

async function prebuild(root: string, config: ExportedConfig = baseConfig): Promise<XcodeProject> {
  const withService: ExportedConfig = withNotificationService(structuredClone(config));
  const ios = withService.mods?.ios ?? {};
  const props = { ...withService, modRawConfig: withService };
  await registered(ios.dangerous)({
    ...props,
    modRequest: modRequest(root, 'dangerous'),
    modResults: null,
  });
  const project = await registered(ios.xcodeproj)({
    ...props,
    modRequest: modRequest(root, 'xcodeproj'),
    modResults: IOSConfig.XcodeUtils.getPbxproj(root),
  });
  return project.modResults;
}

function targetNames(project: XcodeProject): string[] {
  return Object.values(project.pbxNativeTargetSection()).flatMap(
    (target) => Named.safeParse(target).data?.name.replaceAll('"', '') ?? [],
  );
}

function serviceSettings(project: XcodeProject): Record<string, unknown>[] {
  return Object.values(project.pbxXCBuildConfigurationSection()).flatMap((entry) => {
    const settings = Settings.safeParse(entry).data?.buildSettings;
    return settings?.PRODUCT_NAME === `"${SERVICE_TARGET}"` ? [settings] : [];
  });
}

function read(root: string, name: string): string {
  return readFileSync(join(root, 'ios', SERVICE_TARGET, name), 'utf8');
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('the notification service Expo plugin', () => {
  it('adds one extension target beside the app', async () => {
    const root = xcodeApp();

    const project = await prebuild(root);

    expect(targetNames(project)).toEqual(['KROMA', SERVICE_TARGET]);
  });

  it('signs the extension under the app bundle id', async () => {
    const root = xcodeApp();

    const project = await prebuild(root);

    const ids = serviceSettings(project).map((settings) => settings.PRODUCT_BUNDLE_IDENTIFIER);
    const id = '"tv.kroma.app.NotificationService"';
    expect(ids).toEqual([id, id]);
  });

  it('builds the extension for extension-safe API only', async () => {
    const root = xcodeApp();

    const project = await prebuild(root);

    for (const settings of serviceSettings(project)) {
      expect(settings.APPLICATION_EXTENSION_API_ONLY).toBe('YES');
      expect(settings.IPHONEOS_DEPLOYMENT_TARGET).toBe('16.4');
    }
  });

  it('compiles the service the push picture is attached by', async () => {
    const root = xcodeApp();

    await prebuild(root);

    expect(read(root, 'NotificationService.swift')).toContain(
      'final class NotificationService: UNNotificationServiceExtension',
    );
  });

  it('compiles what opens a sealed push and what reads its keys', async () => {
    const root = xcodeApp();

    const project = await prebuild(root);

    const swift = ['NotificationService.swift', 'SealedPush.swift', 'SharedKeychain.swift'];
    for (const name of swift) {
      expect(read(root, name)).not.toBe('');
      expect(project.writeSync()).toContain(`${SERVICE_TARGET}/${name}`);
    }
  });

  it('shares the keychain group of the push keys between the app and the extension', async () => {
    const root = xcodeApp();

    const project = await prebuild(root);
    const entitled = await appEntitlements(root);

    const group = '$(AppIdentifierPrefix)tv.kroma.push';
    const file = `${SERVICE_TARGET}.entitlements`;
    expect(entitled['keychain-access-groups']).toContain(group);
    expect(read(root, file)).toContain(`<array><string>${group}</string></array>`);
    for (const settings of serviceSettings(project)) {
      expect(settings.CODE_SIGN_ENTITLEMENTS).toBe(`${SERVICE_TARGET}/${file}`);
    }
  });

  it('declares the notification service extension point and its class', async () => {
    const root = xcodeApp();

    await prebuild(root);

    const plist = read(root, `${SERVICE_TARGET}-Info.plist`);
    expect(plist).toContain('<string>com.apple.usernotifications.service</string>');
    expect(plist).toContain('<string>$(PRODUCT_MODULE_NAME).NotificationService</string>');
  });

  it('gives the extension the app version and build', async () => {
    const root = xcodeApp();

    await prebuild(root);

    const plist = read(root, `${SERVICE_TARGET}-Info.plist`);
    expect(plist).toContain('<key>CFBundleShortVersionString</key><string>1.2.3</string>');
    expect(plist).toContain('<key>CFBundleVersion</key><string>42</string>');
  });

  it('falls back to a first version when the config names none', async () => {
    const root = xcodeApp();
    const { version: _version, ...unversioned } = baseConfig;

    await prebuild(root, { ...unversioned, ios: { bundleIdentifier: 'tv.kroma.app' } });

    const plist = read(root, `${SERVICE_TARGET}-Info.plist`);
    expect(plist).toContain('<key>CFBundleShortVersionString</key><string>1.0.0</string>');
    expect(plist).toContain('<key>CFBundleVersion</key><string>1</string>');
  });

  it('adds the target once when prebuild runs again', async () => {
    const root = xcodeApp();
    const first = await prebuild(root);
    writeFileSync(join(root, 'ios', 'KROMA.xcodeproj', 'project.pbxproj'), first.writeSync());

    const second = await prebuild(root);

    expect(targetNames(second)).toEqual(['KROMA', SERVICE_TARGET]);
  });

  it('refuses a config with no bundle id', async () => {
    const root = xcodeApp();

    await expect(prebuild(root, { name: 'KROMA', slug: 'kroma' })).rejects.toThrow(
      'no ios.bundleIdentifier',
    );
  });
});
