import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AndroidConfig } from 'expo/config-plugins';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { OTHER_ICONS } from '../src/icons.ts';
import { prebuilt } from './native-app.fixture.ts';

const resources = (root: string, folder: string) =>
  readdirSync(join(root, 'android/app/src/main/res', folder));

async function applicationOf(root: string) {
  const path = join(root, 'android/app/src/main/AndroidManifest.xml');
  const manifest = await AndroidConfig.Manifest.readAndroidManifestAsync(path);
  return AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
}

const xcodeProject = (root: string) =>
  readFileSync(join(root, 'ios/KROMA.xcodeproj/project.pbxproj'), 'utf8');

const IconSet = z.object({ images: z.array(z.looseObject({ filename: z.string() })) });

const iconSetOf = (root: string, icon: string) =>
  join(root, 'ios/KROMA/Images.xcassets', `${icon}.appiconset`);

const iconSet = (root: string, icon: string) =>
  IconSet.parse(JSON.parse(readFileSync(join(iconSetOf(root, icon), 'Contents.json'), 'utf8')));

describe('the icons of an Android phone', () => {
  it('are launcher entries of which only the first is on', async () => {
    const root = await prebuilt('android', 'mobile');

    const entries = (await applicationOf(root))['activity-alias'] ?? [];

    expect(entries.map(({ $ }) => $?.['android:name'])).toEqual([
      '.MainActivity',
      ...OTHER_ICONS.map((icon) => `.icon.${icon}`),
    ]);
    expect(entries.filter(({ $ }) => $?.['android:enabled'] !== 'false')).toHaveLength(1);
    expect(entries[1]).toMatchObject({
      $: { 'android:targetActivity': '.AppActivity', 'android:icon': '@mipmap/app_icon_full' },
      'intent-filter': [
        { category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }] },
      ],
      'meta-data': [{ $: { 'android:name': 'tv.kroma.APP_ICON', 'android:value': 'full' } }],
    });
    expect(entries[1]?.$).not.toHaveProperty('android:banner');
  });

  it('leave the links to the activity, which gives its name to the first entry', async () => {
    const root = await prebuilt('android', 'mobile');

    const [activity] = (await applicationOf(root)).activity ?? [];
    const source = join(root, 'android/app/src/main/java/tv/kroma/app/MainActivity.kt');

    expect(activity?.$).toMatchObject({
      'android:name': '.AppActivity',
      'android:relinquishTaskIdentity': 'true',
    });
    expect(activity?.['intent-filter']).toEqual([
      expect.objectContaining({ data: [{ $: { 'android:scheme': 'kroma' } }] }),
    ]);
    expect(readFileSync(source, 'utf8')).toContain('class AppActivity : ReactActivity()');
  });

  it('come in layers, with one for a themed Home Screen', async () => {
    const root = await prebuilt('android', 'mobile');

    const adaptive = join(root, 'android/app/src/main/res/mipmap-anydpi-v26/app_icon_grumpy.xml');

    expect(readFileSync(adaptive, 'utf8')).toContain('@mipmap/app_icon_grumpy_monochrome');
    expect(resources(root, 'mipmap-xxxhdpi').filter((file) => file.includes('grumpy'))).toEqual([
      'app_icon_grumpy.webp',
      'app_icon_grumpy_background.webp',
      'app_icon_grumpy_foreground.webp',
      'app_icon_grumpy_monochrome.webp',
    ]);
  });
});

describe('the icons of an Android television', () => {
  it('are a banner each', async () => {
    const root = await prebuilt('android', 'tv');

    const entries = (await applicationOf(root))['activity-alias'] ?? [];

    expect(entries.at(-1)?.$).toMatchObject({
      'android:banner': '@drawable/app_icon_headphones_banner',
    });
    expect(resources(root, 'drawable-xxxhdpi')).toHaveLength(OTHER_ICONS.length);
    expect(existsSync(join(root, 'android/app/src/main/res/mipmap-anydpi-v26'))).toBe(false);
  });
});

describe('the icons of an iPhone', () => {
  it('are icon sets of small pictures, which the project names', async () => {
    const root = await prebuilt('ios', 'mobile');

    const { images } = iconSet(root, 'grumpy');

    expect(images.map(({ filename }) => filename)).toEqual([
      'ios@2x.png',
      'ios@2x.png',
      'ios-tinted@2x.png',
      'ios@3x.png',
      'ios@3x.png',
      'ios-tinted@3x.png',
    ]);
    expect(images[2]).toEqual({
      appearances: [{ appearance: 'luminosity', value: 'tinted' }],
      filename: 'ios-tinted@2x.png',
      idiom: 'universal',
      platform: 'ios',
      scale: '2x',
      size: '83.5x83.5',
    });
    expect(xcodeProject(root)).toContain(
      `ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = "${OTHER_ICONS.join(' ')}"`,
    );
  });

  it('are dark on a dark Home Screen when they have a picture for it', async () => {
    const root = await prebuilt('ios', 'mobile');

    const files = iconSet(root, 'daylight').images.map(({ filename }) => filename);

    expect(files).toContain('ios-dark@3x.png');
    expect(files.filter((file) => !existsSync(join(iconSetOf(root, 'daylight'), file)))).toEqual(
      [],
    );
  });

  it('leave a project generated twice as it was', async () => {
    const root = await prebuilt('ios', 'mobile');
    const once = xcodeProject(root);

    await prebuilt('ios', 'mobile', root);

    expect(xcodeProject(root)).toBe(once);
  });
});

describe('the icons of an Apple TV', () => {
  it('are stacks of two layers, each at both sizes', async () => {
    const root = await prebuilt('ios', 'tv');

    const stack = join(root, 'ios/KROMA/Images.xcassets/grumpy.imagestack');

    expect(JSON.parse(readFileSync(join(stack, 'Contents.json'), 'utf8'))).toMatchObject({
      layers: [{ filename: 'front.imagestacklayer' }, { filename: 'back.imagestacklayer' }],
    });
    expect(readdirSync(join(stack, 'back.imagestacklayer/Content.imageset')).sort()).toEqual([
      'Contents.json',
      'back.png',
      'back@2x.png',
    ]);
  });

  it('are named in a list, which Xcode does not write over', async () => {
    const root = await prebuilt('ios', 'tv');

    const plist = readFileSync(join(root, 'ios/KROMA/Info.plist'), 'utf8').replace(/\s/g, '');

    expect(plist).toContain(
      `<key>CFBundleAlternateIcons</key><array><string>${OTHER_ICONS.join('</string><string>')}</string></array>`,
    );
    expect(xcodeProject(root)).toContain('ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = NO');
  });
});
