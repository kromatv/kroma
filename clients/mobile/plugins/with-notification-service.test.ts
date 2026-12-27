import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ExportedConfig, XcodeProject } from 'expo/config-plugins';
import { describe, expect, it } from 'vitest';
import { SERVICE_TARGET, withNotificationService } from './with-notification-service';
import {
  baseConfig,
  extensionSettings,
  modRequest,
  prebuild as prebuildWith,
  readIos,
  registered,
  targetNames,
  xcodeApp,
} from './xcode-app.fixture';

const prebuild = (root: string, config?: ExportedConfig) =>
  prebuildWith(root, withNotificationService, config);

const serviceSettings = (project: XcodeProject) => extensionSettings(project, SERVICE_TARGET);

const read = (root: string, name: string) => readIos(root, SERVICE_TARGET, name);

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
