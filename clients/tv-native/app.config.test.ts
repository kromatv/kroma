import path from 'node:path';
import { productLocales } from '@kromatv/build-info';
import type { ExpoConfig } from 'expo/config';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import tvNativeAppConfig from './app.config';

const STATIC: ExpoConfig = {
  name: 'KROMA',
  slug: 'kroma-tv',
  ios: { infoPlist: { CFBundleAllowMixedLocalizations: true } },
  plugins: [
    ['@kromatv/android-build/plugin', { formFactor: 'tv' }],
    [
      '@kromatv/react-native-tv',
      { package: 'tv.kroma.app', linux: { title: 'KROMA' }, windows: {}, macos: {} },
    ],
    'expo-speech-recognition',
  ],
};

function configured(): Partial<ExpoConfig> {
  return tvNativeAppConfig({
    config: STATIC,
    projectRoot: __dirname,
    staticConfigPath: path.join(__dirname, 'app.json'),
    packageJsonPath: path.join(__dirname, 'package.json'),
  });
}

describe('tvNativeAppConfig', () => {
  it('gives the TV plugin and the tvOS app every language the product offers', () => {
    const locales = productLocales(path.join(__dirname, '..', '..'));

    const config = configured();

    expect(locales).toEqual(expect.arrayContaining(['en', 'fr']));
    expect(config.ios?.infoPlist).toEqual({
      CFBundleAllowMixedLocalizations: true,
      CFBundleLocalizations: locales,
    });
    expect(config.plugins).toEqual([
      ['@kromatv/android-build/plugin', { formFactor: 'tv' }],
      [
        '@kromatv/react-native-tv',
        { package: 'tv.kroma.app', locales, linux: { title: 'KROMA' }, windows: {}, macos: {} },
      ],
      'expo-speech-recognition',
    ]);
  });

  it.each([
    ['stable', 'desktop-stable/linux.json', 'desktop-stable/latest.json'],
    ['canary', 'steamdeck-latest/latest.json', 'windows-latest/latest.json'],
  ])('gives a %s build the feed of its channel', (channel, linux, windows) => {
    vi.stubEnv('KROMA_DESKTOP_FEED', channel);

    const options = z
      .object({
        linux: z.object({ title: z.string(), updates: z.string() }),
        windows: z.object({ updates: z.object({ feed: z.string(), publicKey: z.string() }) }),
      })
      .parse(configured().plugins?.[1]?.[1]);

    expect(options.linux.title).toBe('KROMA');
    expect(options.linux.updates).toContain(linux);
    expect(options.windows.updates.feed).toContain(windows);
  });

  it('refuses a channel no feed serves', () => {
    vi.stubEnv('KROMA_DESKTOP_FEED', 'nightly');

    expect(configured).toThrow('not one of stable, canary');
  });
});
