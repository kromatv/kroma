import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { ConfigPlugin, ExportedConfigWithProps, XcodeProject } from 'expo/config-plugins';
import { withDangerousMod, withInfoPlist, withXcodeProject } from 'expo/config-plugins';
import { z } from 'zod';
import { compileTemplates, type WidgetsPluginOptions } from './compile.ts';
import { extensionIdentity, extensionInfoPlist } from './extension-info-plist.ts';
import {
  assetCatalogJson,
  imageSetJson,
  localizableStrings,
  widgetBundleSwift,
} from './ios-sources.ts';
import { extensionEntitlements, withKeychainGroup } from './keychain-group.ts';

const TARGET = 'KromaWidgetsExtension';
const KEYCHAIN_GROUP = 'tv.kroma.widgets';
const TEMPLATES = 'widget-templates.json';
const SWIFT_TARGETS = ['KromaWidgetsCore', 'KromaWidgetsUI', 'KromaActivitiesUI'];
const SHARED_SWIFT = [
  'ActivityClock.swift',
  'KromaActivityAttributes.swift',
  'SharedKeychain.swift',
  'WidgetPayload.swift',
];
const WIDGET_POINT = { identifier: 'com.apple.widgetkit-extension' };

const BUILD_SETTINGS = {
  SDKROOT: 'iphoneos',
  TARGETED_DEVICE_FAMILY: '"1,2"',
  IPHONEOS_DEPLOYMENT_TARGET: '17.0',
  SWIFT_VERSION: '5.0',
  APPLICATION_EXTENSION_API_ONLY: 'YES',
  CODE_SIGN_ENTITLEMENTS: `${TARGET}/${TARGET}.entitlements`,
  GENERATE_INFOPLIST_FILE: 'NO',
};

const RESOURCE_TYPES: Record<string, string> = {
  '.json': 'text.json',
  '.lproj': 'folder',
  '.xcassets': 'folder.assetcatalog',
};
const CATALOG = 'Assets.xcassets';
const MARK_SET = 'KromaMark.imageset';
const MARK_FILE = 'mark.png';

const NativeTarget = z.object({ name: z.string() });
const PhaseEntry = z.object({ value: z.string() });
const BuildFile = z.object({ fileRef: z.string() });
const FileReference = z.object({ path: z.string(), lastKnownFileType: z.string().optional() });
const BuildConfiguration = z.object({ buildSettings: z.record(z.string(), z.unknown()) });

function isFileReference(value: unknown): value is z.infer<typeof FileReference> {
  return FileReference.safeParse(value).success;
}

function isBuildConfiguration(value: unknown): value is z.infer<typeof BuildConfiguration> {
  return BuildConfiguration.safeParse(value).success;
}

function packageRoot(projectRoot: string): string {
  return path.dirname(
    createRequire(path.join(projectRoot, 'package.json')).resolve('@kromatv/widgets/package.json'),
  );
}

function swiftSources(projectRoot: string): string[] {
  const root = packageRoot(projectRoot);
  const targets = SWIFT_TARGETS.flatMap((target) => {
    const source = path.join(root, 'ios-extension', 'Sources', target);
    return fs
      .readdirSync(source)
      .filter((name) => name.endsWith('.swift'))
      .map((name) => path.join(source, name));
  });
  return [...targets, ...SHARED_SWIFT.map((name) => path.join(root, 'ios', name))];
}

function copySwiftSources(projectRoot: string, folder: string): void {
  for (const file of swiftSources(projectRoot)) {
    fs.copyFileSync(file, path.join(folder, path.basename(file)));
  }
}

function writeFile(folder: string, name: string, contents: string): void {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, name), contents);
}

function writeMark(projectRoot: string, folder: string, mark: string | undefined): void {
  if (!mark) {
    return;
  }
  const set = path.join(folder, CATALOG, MARK_SET);
  writeFile(path.join(folder, CATALOG), 'Contents.json', assetCatalogJson());
  writeFile(set, 'Contents.json', imageSetJson(MARK_FILE));
  fs.copyFileSync(path.join(projectRoot, mark), path.join(set, MARK_FILE));
}

function writeExtension(cfg: ExportedConfigWithProps, options: WidgetsPluginOptions): void {
  const { projectRoot, platformProjectRoot } = cfg.modRequest;
  const folder = path.join(platformProjectRoot, TARGET);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const bundle = compileTemplates(projectRoot, options, path.join(folder, TEMPLATES));
  copySwiftSources(projectRoot, folder);
  writeMark(projectRoot, folder, options.mark);
  writeFile(folder, 'KromaWidgetsBundle.swift', widgetBundleSwift(bundle));
  for (const [locale, strings] of Object.entries(localizableStrings(bundle))) {
    writeFile(path.join(folder, `${locale}.lproj`), 'Localizable.strings', strings);
  }
  writeFile(
    folder,
    `${TARGET}-Info.plist`,
    extensionInfoPlist(extensionIdentity(cfg), WIDGET_POINT),
  );
  writeFile(folder, `${TARGET}.entitlements`, extensionEntitlements(KEYCHAIN_GROUP));
}

const withExtensionFiles: ConfigPlugin<WidgetsPluginOptions> = (config, options) =>
  withDangerousMod(config, [
    'ios',
    (cfg) => {
      writeExtension(cfg, options);
      return cfg;
    },
  ]);

function hasTarget(project: XcodeProject): boolean {
  return Object.values(project.pbxNativeTargetSection()).some(
    (target) => NativeTarget.safeParse(target).data?.name.replaceAll('"', '') === TARGET,
  );
}

function extensionFiles(platformProjectRoot: string): { sources: string[]; resources: string[] } {
  const names = fs
    .readdirSync(path.join(platformProjectRoot, TARGET))
    .sort((a, b) => a.localeCompare(b));
  const inTarget = (name: string) => `${TARGET}/${name}`;
  return {
    sources: names.filter((name) => name.endsWith('.swift')).map(inTarget),
    resources: names.filter((name) => path.extname(name) in RESOURCE_TYPES).map(inTarget),
  };
}

function fileReferenceOf(project: XcodeProject, entry: unknown): unknown {
  const buildFileId = PhaseEntry.safeParse(entry).data?.value;
  const fileRef =
    buildFileId && BuildFile.safeParse(project.pbxBuildFileSection()[buildFileId]).data?.fileRef;
  return fileRef ? project.pbxFileReferenceSection()[fileRef] : undefined;
}

function typeResources(project: XcodeProject, phase: { files: unknown[] }): void {
  for (const entry of phase.files) {
    const reference = fileReferenceOf(project, entry);
    if (isFileReference(reference)) {
      reference.lastKnownFileType =
        RESOURCE_TYPES[path.extname(reference.path.replaceAll('"', ''))];
    }
  }
}

function configureTarget(project: XcodeProject): void {
  const productName = `"${TARGET}"`;
  for (const configuration of Object.values(project.pbxXCBuildConfigurationSection())) {
    if (
      isBuildConfiguration(configuration) &&
      configuration.buildSettings.PRODUCT_NAME === productName
    ) {
      Object.assign(configuration.buildSettings, BUILD_SETTINGS);
    }
  }
}

function addExtensionTarget(project: XcodeProject, cfg: ExportedConfigWithProps): void {
  const appBundleId = cfg.ios?.bundleIdentifier;
  if (!appBundleId) {
    throw new Error('ios widgets: the Expo config has no ios.bundleIdentifier.');
  }
  const { sources, resources } = extensionFiles(cfg.modRequest.platformProjectRoot);
  const target = project.addTarget(TARGET, 'app_extension', TARGET, `${appBundleId}.Widgets`);
  project.addBuildPhase(sources, 'PBXSourcesBuildPhase', 'Sources', target.uuid);
  const { buildPhase } = project.addBuildPhase(
    resources,
    'PBXResourcesBuildPhase',
    'Resources',
    target.uuid,
  );
  typeResources(project, buildPhase);
  project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);
  configureTarget(project);
}

const withExtensionTarget: ConfigPlugin = (config) =>
  withXcodeProject(config, (cfg) => {
    if (!hasTarget(cfg.modResults)) {
      addExtensionTarget(cfg.modResults, cfg);
    }
    return cfg;
  });

const withLiveActivities: ConfigPlugin = (config) =>
  withInfoPlist(config, (cfg) => {
    cfg.modResults.NSSupportsLiveActivities = true;
    return cfg;
  });

/** Adds the WidgetKit extension that draws the app's widgets and Live Activities:
 * the keychain group the app shares with it, and a `KromaWidgetsExtension` target
 * built from the templates the app's widget entry compiles to and this package's
 * Swift. */
export const withIosWidgets: ConfigPlugin<WidgetsPluginOptions> = (config, options) =>
  withExtensionTarget(
    withExtensionFiles(withLiveActivities(withKeychainGroup(config, KEYCHAIN_GROUP)), options),
  );
