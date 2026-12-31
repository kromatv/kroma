import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { OTHER_ICONS } from '../src/icons.ts';
import { artOf, place } from './art.ts';
import { withIconsInCatalog, writeContents } from './asset-catalog.ts';
import { withBuildSetting } from './build-setting.ts';

const SIZES = [
  { scale: '2x', size: '83.5x83.5' },
  { scale: '3x', size: '76x76' },
] as const;
const LOOKS = [undefined, 'dark', 'tinted'] as const;

function pictureOf(icon: string, look: string | undefined, scale: string): string {
  const own = `ios-${look}@${scale}.png`;
  return look && existsSync(artOf(icon, own)) ? own : `ios@${scale}.png`;
}

function imagesOf(icon: string) {
  return SIZES.flatMap(({ scale, size }) =>
    LOOKS.map((look) => ({
      appearances: look && [{ appearance: 'luminosity', value: look }],
      filename: pictureOf(icon, look, scale),
      idiom: 'universal',
      platform: 'ios',
      scale,
      size,
    })),
  );
}

function writeIconSet(icon: string, catalog: string): void {
  const set = join(catalog, `${icon}.appiconset`);
  const images = imagesOf(icon);
  writeContents(set, { images });
  for (const { filename } of images) {
    place(artOf(icon, filename), join(set, filename));
  }
}

/** Gives the iPhone and iPad app the icons a person can change to. Xcode writes
 * them in its Info.plist. */
export const withIphoneIcons: ConfigPlugin = (config) =>
  withBuildSetting(withIconsInCatalog(config, writeIconSet), {
    name: 'ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES',
    value: `"${OTHER_ICONS.join(' ')}"`,
  });
