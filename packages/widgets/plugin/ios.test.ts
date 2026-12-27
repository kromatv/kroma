import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ExportedConfig, XcodeProject } from 'expo/config-plugins';
import { IOSConfig } from 'expo/config-plugins';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { TemplateBundle } from '../src/template/schema.ts';
import type { WidgetsPluginOptions } from './compile.ts';
import { withIosWidgets } from './ios.ts';
import { app, widget } from './widget-app.fixture.ts';

type Entitlements = Parameters<ReturnType<typeof iosMods>['entitlements']>[0]['modResults'];

type InfoPlist = Parameters<ReturnType<typeof iosMods>['infoPlist']>[0]['modResults'];

const TARGET = 'KromaWidgetsExtension';
const GROUPS = 'keychain-access-groups';
const KEYCHAIN_GROUP = '$(AppIdentifierPrefix)tv.kroma.widgets';
const OWN_GROUP = '$(AppIdentifierPrefix)$(PRODUCT_BUNDLE_IDENTIFIER)';
const FIXTURE = fileURLToPath(new URL('fixtures/app.pbxproj', import.meta.url));

const Named = z.object({ name: z.string() });
const Reference = z.object({ path: z.string(), lastKnownFileType: z.string().optional() });
const Settings = z.object({ buildSettings: z.record(z.string(), z.unknown()) });

const baseConfig = {
  name: 'KROMA',
  slug: 'kroma',
  version: '1.2.3',
  ios: { bundleIdentifier: 'tv.kroma.app', buildNumber: '42' },
} satisfies ExportedConfig;

function registered<T>(mod: T | undefined): T {
  if (!mod) {
    throw new Error('an iOS mod was not registered');
  }
  return mod;
}

function iosMods(config: ExportedConfig) {
  const ios = config.mods?.ios ?? {};
  return {
    dangerous: registered(ios.dangerous),
    entitlements: registered(ios.entitlements),
    infoPlist: registered(ios.infoPlist),
    xcodeproj: registered(ios.xcodeproj),
  };
}

function xcodeApp(widgets: string[]): string {
  const root = app(widgets);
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

type Prebuilt = { entitlements: Entitlements; infoPlist: InfoPlist; project: XcodeProject };

async function prebuild(
  root: string,
  options: WidgetsPluginOptions = { entry: 'widgets.ts' },
  {
    config = baseConfig,
    entitlements = {},
  }: { config?: ExportedConfig; entitlements?: Entitlements } = {},
): Promise<Prebuilt> {
  const withWidgets = withIosWidgets(structuredClone(config), options);
  const mods = iosMods(withWidgets);
  const props = { ...withWidgets, modRawConfig: withWidgets };
  await mods.dangerous({ ...props, modRequest: modRequest(root, 'dangerous'), modResults: null });
  const plist = await mods.entitlements({
    ...props,
    modRequest: modRequest(root, 'entitlements'),
    modResults: entitlements,
  });
  const { modResults: infoPlist } = await mods.infoPlist({
    ...props,
    modRequest: modRequest(root, 'infoPlist'),
    modResults: {},
  });
  const project = await mods.xcodeproj({
    ...props,
    modRequest: modRequest(root, 'xcodeproj'),
    modResults: IOSConfig.XcodeUtils.getPbxproj(root),
  });
  return { entitlements: plist.modResults, infoPlist, project: project.modResults };
}

function extension(root: string, ...path: string[]): string {
  return join(root, 'ios', TARGET, ...path);
}

function read(root: string, ...path: string[]): string {
  return readFileSync(extension(root, ...path), 'utf8');
}

function targetNames(project: XcodeProject): string[] {
  return Object.values(project.pbxNativeTargetSection()).flatMap(
    (target) => Named.safeParse(target).data?.name.replaceAll('"', '') ?? [],
  );
}

function fileTypes(project: XcodeProject): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.values(project.pbxFileReferenceSection()).flatMap((entry) => {
      const reference = Reference.safeParse(entry).data;
      return reference ? [[reference.path.replaceAll('"', ''), reference.lastKnownFileType]] : [];
    }),
  );
}

function extensionSettings(project: XcodeProject): Record<string, unknown>[] {
  return Object.values(project.pbxXCBuildConfigurationSection()).flatMap((entry) => {
    const settings = Settings.safeParse(entry).data?.buildSettings;
    return settings?.PRODUCT_NAME === `"${TARGET}"` ? [settings] : [];
  });
}

describe('the iOS widgets Expo plugin', () => {
  it('writes the compiled templates into the extension', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);

    await prebuild(root);

    const bundle = TemplateBundle.parse(JSON.parse(read(root, 'widget-templates.json')));
    expect(bundle.widgets.map((compiled) => compiled.kind)).toEqual(['next-up']);
  });

  it('copies the interpreter and declares one widget per kind', async () => {
    const root = xcodeApp([widget('next-up', 'small'), widget('recent', 'medium')]);

    await prebuild(root);

    expect(existsSync(extension(root, 'KromaProvider.swift'))).toBe(true);
    expect(existsSync(extension(root, 'SharedKeychain.swift'))).toBe(true);
    expect(existsSync(extension(root, 'WidgetPayload.swift'))).toBe(true);
    expect(read(root, 'KromaWidgetsBundle.swift')).toContain(
      '    NextUpWidget()\n    RecentWidget()\n    KromaActivityWidget()\n',
    );
  });

  it('draws the Live Activities in the extension, and says the app has some', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);

    const { infoPlist } = await prebuild(root);

    expect(infoPlist.NSSupportsLiveActivities).toBe(true);
    expect(readdirSync(extension(root))).toEqual(
      expect.arrayContaining([
        'ActivityClock.swift',
        'KromaActivityAttributes.swift',
        'KromaActivityWidget.swift',
        'PressActivityIntent.swift',
      ]),
    );
  });

  it('writes the gallery strings once per locale', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);

    await prebuild(root);

    expect(read(root, 'fr.lproj', 'Localizable.strings')).toContain(
      '"widget.next-up.name" = "A suivre";',
    );
    expect(read(root, 'en.lproj', 'Localizable.strings')).toContain(
      '"widget.next-up.name" = "Next up";',
    );
  });

  it('gives the extension the app version and build', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);

    await prebuild(root);

    const plist = read(root, `${TARGET}-Info.plist`);
    expect(plist).toContain('<key>CFBundleShortVersionString</key><string>1.2.3</string>');
    expect(plist).toContain('<key>CFBundleVersion</key><string>42</string>');
    expect(plist).toContain('<key>CFBundleDisplayName</key><string>KROMA</string>');
  });

  it('falls back to a first version when the config names none', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);
    const config = { ...baseConfig, version: undefined, ios: { bundleIdentifier: 'tv.kroma.app' } };

    await prebuild(root, undefined, { config });

    const plist = read(root, `${TARGET}-Info.plist`);
    expect(plist).toContain('<key>CFBundleShortVersionString</key><string>1.0.0</string>');
    expect(plist).toContain('<key>CFBundleVersion</key><string>1</string>');
  });

  it('puts the mark in an asset catalog only when the app gives one', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);
    writeFileSync(join(root, 'mark.png'), 'png bytes');
    const bare = xcodeApp([widget('next-up', 'small')]);

    await prebuild(root, { entry: 'widgets.ts', mark: 'mark.png' });
    await prebuild(bare);

    expect(read(root, 'Assets.xcassets', 'KromaMark.imageset', 'mark.png')).toBe('png bytes');
    expect(read(root, 'Assets.xcassets', 'KromaMark.imageset', 'Contents.json')).toContain(
      '"filename": "mark.png"',
    );
    expect(existsSync(extension(bare, 'Assets.xcassets'))).toBe(false);
  });

  it('removes what an earlier prebuild left in the extension folder', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);
    mkdirSync(extension(root), { recursive: true });
    writeFileSync(extension(root, 'Stale.swift'), 'struct Stale {}');

    await prebuild(root);

    expect(readdirSync(extension(root))).not.toContain('Stale.swift');
  });

  it('adds the widget keychain group after the groups the app had', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);

    const own = await prebuild(root, undefined, {
      entitlements: { [GROUPS]: ['$(AppIdentifierPrefix)tv.kroma.other', KEYCHAIN_GROUP] },
    });
    const none = await prebuild(root);

    expect(own.entitlements[GROUPS]).toEqual([
      '$(AppIdentifierPrefix)tv.kroma.other',
      KEYCHAIN_GROUP,
    ]);
    expect(none.entitlements[GROUPS]).toEqual([OWN_GROUP, KEYCHAIN_GROUP]);
    expect(read(root, `${TARGET}.entitlements`)).toContain(`<string>${KEYCHAIN_GROUP}</string>`);
  });

  it('adds the extension target under the app bundle id', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);

    const { project } = await prebuild(root);

    expect(targetNames(project)).toEqual(['KROMA', TARGET]);
    expect(
      extensionSettings(project).map((settings) => settings.PRODUCT_BUNDLE_IDENTIFIER),
    ).toEqual(['"tv.kroma.app.Widgets"', '"tv.kroma.app.Widgets"']);
  });

  it('builds the extension for iOS 17 with its own entitlements and Info.plist', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);

    const { project } = await prebuild(root);

    for (const settings of extensionSettings(project)) {
      expect(settings).toMatchObject({
        IPHONEOS_DEPLOYMENT_TARGET: '17.0',
        APPLICATION_EXTENSION_API_ONLY: 'YES',
        CODE_SIGN_ENTITLEMENTS: `${TARGET}/${TARGET}.entitlements`,
        GENERATE_INFOPLIST_FILE: 'NO',
      });
    }
  });

  it('types the templates, the strings and the asset catalog as resources', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);
    writeFileSync(join(root, 'mark.png'), 'png bytes');

    const { project } = await prebuild(root, { entry: 'widgets.ts', mark: 'mark.png' });

    expect(fileTypes(project)).toMatchObject({
      [`${TARGET}/widget-templates.json`]: 'text.json',
      [`${TARGET}/en.lproj`]: 'folder',
      [`${TARGET}/Assets.xcassets`]: 'folder.assetcatalog',
    });
  });

  it('adds the target once when the project already has it', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);
    const { project } = await prebuild(root);
    writeFileSync(join(root, 'ios', 'KROMA.xcodeproj', 'project.pbxproj'), project.writeSync());

    const again = await prebuild(root);

    expect(targetNames(again.project)).toEqual(['KROMA', TARGET]);
  });

  it('refuses a config with no iOS bundle id', async () => {
    const root = xcodeApp([widget('next-up', 'small')]);

    await expect(prebuild(root, undefined, { config: { ...baseConfig, ios: {} } })).rejects.toThrow(
      'ios widgets: the Expo config has no ios.bundleIdentifier.',
    );
  });
});
