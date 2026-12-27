import fs from 'node:fs';
import path from 'node:path';
import type { ConfigPlugin, ExportedConfigWithProps, XcodeProject } from 'expo/config-plugins';
import { withDangerousMod, withXcodeProject } from 'expo/config-plugins';
import {
  extensionIdentity,
  extensionInfoPlist,
  type ExtensionPoint,
} from '@kromatv/widgets/plugin/extension-info-plist';
import { extensionEntitlements } from '@kromatv/widgets/plugin/keychain-group';
import { z } from 'zod';

/** An app extension built beside the phone app: its Xcode target, what its bundle
 * id adds to the app's, the Swift files it is made of, and the keychain group it
 * shares with the app when it needs one. */
export interface AppExtension {
  target: string;
  bundleSuffix: string;
  sources: string[];
  point: ExtensionPoint;
  keychainGroup?: string;
}

const plistOf = ({ target }: AppExtension) => `${target}-Info.plist`;
const entitlementsOf = ({ target }: AppExtension) => `${target}.entitlements`;

function buildSettings(extension: AppExtension): Record<string, string> {
  return {
    SDKROOT: 'iphoneos',
    TARGETED_DEVICE_FAMILY: '"1,2"',
    IPHONEOS_DEPLOYMENT_TARGET: '16.4',
    SWIFT_VERSION: '5.0',
    APPLICATION_EXTENSION_API_ONLY: 'YES',
    GENERATE_INFOPLIST_FILE: 'NO',
    ...(extension.keychainGroup && {
      CODE_SIGN_ENTITLEMENTS: `${extension.target}/${entitlementsOf(extension)}`,
    }),
  };
}

function writeFiles(cfg: ExportedConfigWithProps, extension: AppExtension): void {
  const folder = path.join(cfg.modRequest.platformProjectRoot, extension.target);
  fs.mkdirSync(folder, { recursive: true });
  for (const source of extension.sources) {
    fs.copyFileSync(source, path.join(folder, path.basename(source)));
  }
  if (extension.keychainGroup) {
    fs.writeFileSync(
      path.join(folder, entitlementsOf(extension)),
      extensionEntitlements(extension.keychainGroup),
    );
  }
  fs.writeFileSync(
    path.join(folder, plistOf(extension)),
    extensionInfoPlist(extensionIdentity(cfg), extension.point),
  );
}

const ConfigurationList = z.object({
  buildConfigurations: z.array(z.object({ value: z.string() })),
});
const Configured = z.object({ buildSettings: z.record(z.string(), z.unknown()) });

function hasSettings(entry: unknown): entry is z.infer<typeof Configured> {
  return Configured.safeParse(entry).success;
}

function settingsOf(project: XcodeProject, listId: unknown): Record<string, unknown>[] {
  const lists: Record<string, unknown> = project.pbxXCConfigurationList();
  const configurations: Record<string, unknown> = project.pbxXCBuildConfigurationSection();
  const list = ConfigurationList.parse(lists[String(listId)]);
  return list.buildConfigurations.flatMap(({ value }) => {
    const entry = configurations[value];
    return hasSettings(entry) ? [entry.buildSettings] : [];
  });
}

function addTarget(project: XcodeProject, extension: AppExtension, appBundleId: string): void {
  const { target: name, bundleSuffix, sources } = extension;
  const target = project.addTarget(name, 'app_extension', name, `${appBundleId}.${bundleSuffix}`);
  const files = sources.map((source) => `${name}/${path.basename(source)}`);
  project.addBuildPhase(files, 'PBXSourcesBuildPhase', 'Sources', target.uuid);
  project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);
  for (const settings of settingsOf(project, target.pbxNativeTarget.buildConfigurationList)) {
    Object.assign(settings, buildSettings(extension));
  }
}

/** Adds `extension` to the app's Xcode project, once however often prebuild runs. */
export const withAppExtension: ConfigPlugin<AppExtension> = (config, extension) =>
  withXcodeProject(
    withDangerousMod(config, [
      'ios',
      (cfg) => {
        writeFiles(cfg, extension);
        return cfg;
      },
    ]),
    (cfg) => {
      const appBundleId = cfg.ios?.bundleIdentifier;
      if (!appBundleId) {
        throw new Error(`${extension.target}: the Expo config has no ios.bundleIdentifier.`);
      }
      if (!cfg.modResults.pbxTargetByName(`"${extension.target}"`)) {
        addTarget(cfg.modResults, extension, appBundleId);
      }
      return cfg;
    },
  );
