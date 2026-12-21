import fs from 'node:fs';
import path from 'node:path';
import type { ConfigPlugin, ExportedConfigWithProps, XcodeProject } from 'expo/config-plugins';
import { withDangerousMod, withXcodeProject } from 'expo/config-plugins';
import { extensionInfoPlist } from '@kromatv/widgets/plugin/extension-info-plist';
import { z } from 'zod';

/** The app extension that puts a notification's picture on the banner. */
export const SERVICE_TARGET = 'KromaNotificationService';

const SOURCE = 'NotificationService.swift';
const PLIST = `${SERVICE_TARGET}-Info.plist`;

const BUILD_SETTINGS = {
  SDKROOT: 'iphoneos',
  TARGETED_DEVICE_FAMILY: '"1,2"',
  IPHONEOS_DEPLOYMENT_TARGET: '16.4',
  SWIFT_VERSION: '5.0',
  APPLICATION_EXTENSION_API_ONLY: 'YES',
  GENERATE_INFOPLIST_FILE: 'NO',
};

const SERVICE_POINT = {
  identifier: 'com.apple.usernotifications.service',
  principalClass: '$(PRODUCT_MODULE_NAME).NotificationService',
};

function writeService(cfg: ExportedConfigWithProps): void {
  const folder = path.join(cfg.modRequest.platformProjectRoot, SERVICE_TARGET);
  fs.mkdirSync(folder, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'notification-service', SOURCE), path.join(folder, SOURCE));
  const identity = {
    version: cfg.version ?? '1.0.0',
    build: cfg.ios?.buildNumber ?? '1',
    displayName: cfg.name,
  };
  fs.writeFileSync(path.join(folder, PLIST), extensionInfoPlist(identity, SERVICE_POINT));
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

function addService(project: XcodeProject, appBundleId: string): void {
  const target = project.addTarget(
    SERVICE_TARGET,
    'app_extension',
    SERVICE_TARGET,
    `${appBundleId}.NotificationService`,
  );
  const sources = [`${SERVICE_TARGET}/${SOURCE}`];
  project.addBuildPhase(sources, 'PBXSourcesBuildPhase', 'Sources', target.uuid);
  project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);
  for (const settings of settingsOf(project, target.pbxNativeTarget.buildConfigurationList)) {
    Object.assign(settings, BUILD_SETTINGS);
  }
}

/** Adds the Notification Service Extension that downloads the `imageUrl` a push
 * carries and attaches it, which is the only way iOS shows a remote picture. */
export const withNotificationService: ConfigPlugin = (config) =>
  withXcodeProject(
    withDangerousMod(config, [
      'ios',
      (cfg) => {
        writeService(cfg);
        return cfg;
      },
    ]),
    (cfg) => {
      const appBundleId = cfg.ios?.bundleIdentifier;
      if (!appBundleId) {
        throw new Error('notification service: the Expo config has no ios.bundleIdentifier.');
      }
      if (!cfg.modResults.pbxTargetByName(`"${SERVICE_TARGET}"`)) {
        addService(cfg.modResults, appBundleId);
      }
      return cfg;
    },
  );

export default withNotificationService;
