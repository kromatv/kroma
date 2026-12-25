import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const LISTINGS = 'fastlane/metadata/apple';

/** The two platforms of the listing, by the name App Store Connect gives them. */
export const PLATFORMS = { ios: 'IOS', tvos: 'TV_OS' } as const;

/** A platform's folder in the listing. */
export type PlatformFolder = keyof typeof PLATFORMS;

/** The size each folder of screenshots fills. Apple scales it down for the smaller screens. */
export const DISPLAYS: Record<PlatformFolder, Record<string, string>> = {
  ios: { iphone: 'APP_IPHONE_67', ipad: 'APP_IPAD_PRO_3GEN_129' },
  tvos: { 'apple-tv': 'APP_APPLE_TV' },
};

/** The texts of one platform's page. An app that was never on the store has no `whatsNew`. */
export interface PageTexts {
  description: string;
  keywords: string;
  promotionalText: string;
  whatsNew?: string;
}

const LIMITS: Record<string, number> = {
  subtitle: 30,
  keywords: 100,
  promotional_text: 170,
  description: 4000,
};

/** A picture of the listing, with the checksum App Store Connect keeps of it. */
export interface Shot {
  name: string;
  bytes: Buffer;
  md5: string;
}

const visible = (dir: string) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => !name.startsWith('.'))
        .sort((a, b) => a.localeCompare(b, 'en'))
    : [];

function readText(dir: string, name: string): string {
  const text = readFileSync(join(dir, `${name}.txt`), 'utf8').trim();
  const limit = LIMITS[name] ?? 0;
  if (text.length === 0 || text.length > limit) {
    throw new Error(`${dir}/${name}.txt has ${text.length} characters, Apple takes 1 to ${limit}`);
  }
  return text;
}

/** The languages the repository at `root` has a listing in, as App Store Connect spells them. */
export const locales = (root: string): string[] => visible(join(root, LISTINGS));

/** The line under the app's name, one for both platforms. */
export const readSubtitle = (root: string, locale: string): string =>
  readText(join(root, LISTINGS, locale), 'subtitle');

/** One platform's texts in one language, refused when one is empty or over Apple's limit. */
export function readTexts(root: string, locale: string, platform: PlatformFolder): PageTexts {
  const dir = join(root, LISTINGS, locale, platform);
  return {
    description: readText(dir, 'description'),
    keywords: readText(dir, 'keywords'),
    promotionalText: readText(dir, 'promotional_text'),
  };
}

function readShot(file: string): Shot {
  const bytes = readFileSync(file);
  return { name: basename(file), bytes, md5: createHash('md5').update(bytes).digest('hex') };
}

/** One platform's screenshots in one language, by display, in the order the store shows them. */
export function readShots(
  root: string,
  locale: string,
  platform: PlatformFolder,
): Map<string, Shot[]> {
  const dir = join(root, LISTINGS, locale, platform);
  return new Map(
    Object.entries(DISPLAYS[platform]).map(([folder, display]) => [
      display,
      visible(join(dir, folder)).map((name) => readShot(join(dir, folder, name))),
    ]),
  );
}
