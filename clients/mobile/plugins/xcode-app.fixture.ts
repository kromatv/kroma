import { copyFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConfigPlugin, ExportedConfig, XcodeProject } from 'expo/config-plugins';
import { IOSConfig } from 'expo/config-plugins';
import { z } from 'zod';

const FIXTURE = join(__dirname, 'fixtures', 'app.pbxproj');
const Named = z.object({ name: z.string() });
const Settings = z.object({ buildSettings: z.record(z.string(), z.unknown()) });

export const baseConfig = {
  name: 'KROMA',
  slug: 'kroma',
  version: '1.2.3',
  ios: { bundleIdentifier: 'tv.kroma.app', buildNumber: '42' },
} satisfies ExportedConfig;

/** The folder of an app whose Xcode project has no extension yet. */
export function xcodeApp(): string {
  const root = mkdtempSync(join(tmpdir(), 'kroma-nse-'));
  mkdirSync(join(root, 'ios', 'KROMA.xcodeproj'), { recursive: true });
  copyFileSync(FIXTURE, join(root, 'ios', 'KROMA.xcodeproj', 'project.pbxproj'));
  return root;
}

export function modRequest(root: string, modName: string) {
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

export function registered<T>(mod: T | undefined): T {
  if (!mod) {
    throw new Error('an iOS mod was not registered');
  }
  return mod;
}

/** The app's Xcode project once `plugin` has run on it, its files written under
 *  `root`. */
export async function prebuild(
  root: string,
  plugin: ConfigPlugin,
  config: ExportedConfig = baseConfig,
): Promise<XcodeProject> {
  const withPlugin: ExportedConfig = plugin(structuredClone(config));
  const ios = withPlugin.mods?.ios ?? {};
  const props = { ...withPlugin, modRawConfig: withPlugin };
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

export function targetNames(project: XcodeProject): string[] {
  return Object.values(project.pbxNativeTargetSection()).flatMap(
    (target) => Named.safeParse(target).data?.name.replaceAll('"', '') ?? [],
  );
}

export function extensionSettings(
  project: XcodeProject,
  target: string,
): Record<string, unknown>[] {
  return Object.values(project.pbxXCBuildConfigurationSection()).flatMap((entry) => {
    const settings = Settings.safeParse(entry).data?.buildSettings;
    return settings?.PRODUCT_NAME === `"${target}"` ? [settings] : [];
  });
}

export function readIos(root: string, target: string, name: string): string {
  return readFileSync(join(root, 'ios', target, name), 'utf8');
}
