import { join } from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { withInfoPlist } from 'expo/config-plugins';
import { OTHER_ICONS } from '../src/icons.ts';
import { artOf, place } from './art.ts';
import { withIconsInCatalog, writeContents } from './asset-catalog.ts';
import { withBuildSetting } from './build-setting.ts';

const LAYERS = ['front', 'back'] as const;
const SCALES = [
  { scale: '1x', suffix: '' },
  { scale: '2x', suffix: '@2x' },
] as const;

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

function writeImageStack(icon: string, catalog: string): void {
  const stack = join(catalog, `${icon}.imagestack`);
  const folders = LAYERS.map((layer) => ({ layer, filename: `${layer}.imagestacklayer` }));
  writeContents(stack, { layers: folders.map(({ filename }) => ({ filename })) });
  for (const { layer, filename } of folders) {
    writeLayer(icon, layer, join(stack, filename));
  }
}

const withIconNames: ConfigPlugin = (config) =>
  withInfoPlist(config, (cfg) => {
    cfg.modResults.CFBundleIcons = { CFBundleAlternateIcons: [...OTHER_ICONS] };
    return cfg;
  });

/** Gives the Apple TV app the icons a person can change to. tvOS reads their
 * names in a list of the Info.plist. Asked to include every icon, Xcode writes
 * iOS's dictionary there instead, which App Store Connect refuses. */
export const withAppleTvIcons: ConfigPlugin = (config) =>
  withBuildSetting(withIconNames(withIconsInCatalog(config, writeImageStack)), {
    name: 'ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS',
    value: 'NO',
  });
