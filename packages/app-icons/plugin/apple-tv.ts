import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { IOSConfig, withDangerousMod, withInfoPlist } from 'expo/config-plugins';
import { OTHER_ICONS } from '../src/icons.ts';
import { withAppTarget } from './app-target.ts';
import { artOf, place } from './art.ts';

const LAYERS = ['front', 'back'] as const;
const SCALES = [
  { scale: '1x', suffix: '' },
  { scale: '2x', suffix: '@2x' },
] as const;
const INFO = { author: 'xcode', version: 1 };

function writeContents(folder: string, contents: object): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, 'Contents.json'),
    JSON.stringify({ ...contents, info: INFO }, null, 2),
  );
}

function writeLayer(icon: string, layer: string, folder: string): void {
  const images = join(folder, 'Content.imageset');
  writeContents(folder, {});
  writeContents(images, {
    images: SCALES.map(({ scale, suffix }) => ({
      idiom: 'tv',
      filename: `${layer}${suffix}.png`,
      scale,
    })),
  });
  for (const { suffix } of SCALES) {
    place(artOf(icon, `tv-${layer}${suffix}.png`), join(images, `${layer}${suffix}.png`));
  }
}

/** Writes `icon` in the asset catalog of an Apple TV app: a stack of layers the
 * remote moves apart, called what the app asks for. */
export function writeImageStack(icon: string, catalog: string): void {
  const stack = join(catalog, `${icon}.imagestack`);
  const folders = LAYERS.map((layer) => ({ layer, filename: `${layer}.imagestacklayer` }));
  writeContents(stack, { layers: folders.map(({ filename }) => ({ filename })) });
  for (const { layer, filename } of folders) {
    writeLayer(icon, layer, join(stack, filename));
  }
}

const withImageStacks: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    'ios',
    (cfg) => {
      const app = IOSConfig.Paths.getSourceRoot(cfg.modRequest.projectRoot);
      for (const icon of OTHER_ICONS) {
        writeImageStack(icon, join(app, 'Images.xcassets'));
      }
      return cfg;
    },
  ]);

const withIconNames: ConfigPlugin = (config) =>
  withInfoPlist(config, (cfg) => {
    cfg.modResults.CFBundleIcons = { CFBundleAlternateIcons: [...OTHER_ICONS] };
    return cfg;
  });

/** Gives the Apple TV app the icons a person can change to. tvOS reads their
 * names in a list of the Info.plist. Asked to include every icon, Xcode writes
 * iOS's dictionary there instead, which App Store Connect refuses. */
export const withAppleTvIcons: ConfigPlugin = (config) =>
  withAppTarget(withIconNames(withImageStacks(config)), ({ set }) =>
    set('ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS', 'NO'),
  );
