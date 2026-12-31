import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withMainActivity,
} from 'expo/config-plugins';
import { OTHER_ICONS } from '../src/icons.ts';
import { artOf, place } from './art.ts';
import { renamedActivity, addLauncherEntries } from './launcher-entries.ts';

type Files = readonly (readonly [folder: string, art: string, name: string])[];

interface AndroidIconsOptions {
  formFactor: 'mobile' | 'tv';
}

const PHONE: Files = [
  ['mipmap-xxxhdpi', 'android-flat.webp', ''],
  ['mipmap-xxxhdpi', 'android-foreground.webp', '_foreground'],
  ['mipmap-xxxhdpi', 'android-background.webp', '_background'],
  ['mipmap-xxxhdpi', 'android-monochrome.webp', '_monochrome'],
];
const TELEVISION: Files = [
  ['mipmap-xxxhdpi', 'android-flat.webp', ''],
  ['drawable-xxxhdpi', 'tv-banner.webp', '_banner'],
];

const resourceOf = (icon: string) => `app_icon_${icon}`;

const ADAPTIVE_LAYERS = ['background', 'foreground', 'monochrome'];

const adaptiveIcon = (resource: string) =>
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">',
    ...ADAPTIVE_LAYERS.map((it) => `  <${it} android:drawable="@mipmap/${resource}_${it}" />`),
    '</adaptive-icon>',
    '',
  ].join('\n');

function writeResources(icon: string, res: string, { formFactor }: AndroidIconsOptions): void {
  const resource = resourceOf(icon);
  for (const [folder, art, suffix] of formFactor === 'tv' ? TELEVISION : PHONE) {
    place(artOf(icon, art), join(res, folder, `${resource}${suffix}.webp`));
  }
  if (formFactor === 'mobile') {
    const adaptive = join(res, 'mipmap-anydpi-v26');
    mkdirSync(adaptive, { recursive: true });
    writeFileSync(join(adaptive, `${resource}.xml`), adaptiveIcon(resource));
  }
}

const withResources: ConfigPlugin<AndroidIconsOptions> = (config, options) =>
  withDangerousMod(config, [
    'android',
    async (cfg) => {
      const res = await AndroidConfig.Paths.getResourceFolderAsync(cfg.modRequest.projectRoot);
      for (const icon of OTHER_ICONS) {
        writeResources(icon, res, options);
      }
      return cfg;
    },
  ]);

const withRenamedActivity: ConfigPlugin = (config) =>
  withMainActivity(config, (cfg) => {
    cfg.modResults.contents = renamedActivity(cfg.modResults.contents);
    return cfg;
  });

const entryOf = (icon: string, { formFactor }: AndroidIconsOptions) => {
  const picture = resourceOf(icon);
  return { icon, picture, banner: formFactor === 'tv' ? `${picture}_banner` : undefined };
};

/** Gives the Android app one launcher entry per icon, the first of them on. */
export const withAndroidIcons: ConfigPlugin<AndroidIconsOptions> = (config, options) =>
  withAndroidManifest(withRenamedActivity(withResources(config, options)), (cfg) => {
    addLauncherEntries(
      AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults),
      OTHER_ICONS.map((icon) => entryOf(icon, options)),
    );
    return cfg;
  });
