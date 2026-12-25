import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { root } from '../root';
import { TempRoot } from '../temp-root.fixture';
import { locales, PLATFORMS, readShots, readSubtitle, readTexts } from './listing';

const repo = new TempRoot();
const at = (file: string) => `fastlane/metadata/apple/${file}`;

const texts = (dir: string, over: Record<string, string> = {}) => ({
  [at(`${dir}/description.txt`)]: 'Your movies deserve better.\n',
  [at(`${dir}/keywords.txt`)]: 'media,nas\n',
  [at(`${dir}/promotional_text.txt`)]: 'No ads.\n',
  ...over,
});

afterEach(() => {
  repo.empty();
});

describe('locales', () => {
  it('lists the languages in order and leaves hidden files out', () => {
    repo.write({
      [at('fr-FR/subtitle.txt')]: 'a',
      [at('en-US/subtitle.txt')]: 'b',
      [at('.DS_Store')]: '',
    });

    expect(locales(repo.path)).toEqual(['en-US', 'fr-FR']);
  });

  it('is empty without a listing', () => {
    expect(locales(repo.path)).toEqual([]);
  });
});

describe('readTexts', () => {
  it('reads the three texts of a platform without their last newline', () => {
    repo.write(texts('en-US/ios'));

    expect(readTexts(repo.path, 'en-US', 'ios')).toEqual({
      description: 'Your movies deserve better.',
      keywords: 'media,nas',
      promotionalText: 'No ads.',
    });
  });

  it('takes a text at the limit and refuses one character more', () => {
    repo.write(texts('en-US/ios', { [at('en-US/ios/keywords.txt')]: 'k'.repeat(100) }));
    expect(readTexts(repo.path, 'en-US', 'ios').keywords).toHaveLength(100);

    repo.write({ [at('en-US/ios/keywords.txt')]: 'k'.repeat(101) });
    expect(() => readTexts(repo.path, 'en-US', 'ios')).toThrow(
      /keywords\.txt has 101 characters, Apple takes 1 to 100/,
    );
  });

  it('refuses an empty subtitle', () => {
    repo.write({ [at('en-US/subtitle.txt')]: '\n' });

    expect(() => readSubtitle(repo.path, 'en-US')).toThrow(/has 0 characters/);
  });
});

describe('readShots', () => {
  it('gives each display its pictures in the order of their names', () => {
    repo.write({
      [at('en-US/ios/iphone/2-detail.jpg')]: 'two',
      [at('en-US/ios/iphone/1-home.jpg')]: 'one',
    });

    const shots = readShots(repo.path, 'en-US', 'ios');

    expect([...shots.keys()]).toEqual(['APP_IPHONE_67', 'APP_IPAD_PRO_3GEN_129']);
    expect(shots.get('APP_IPAD_PRO_3GEN_129')).toEqual([]);
    expect(shots.get('APP_IPHONE_67')).toEqual([
      {
        name: '1-home.jpg',
        bytes: Buffer.from('one'),
        md5: createHash('md5').update('one').digest('hex'),
      },
      {
        name: '2-detail.jpg',
        bytes: Buffer.from('two'),
        md5: createHash('md5').update('two').digest('hex'),
      },
    ]);
  });
});

describe('the listing of this repository', () => {
  it.each(locales(root))('fits what Apple takes in %s', (locale) => {
    expect(readSubtitle(root, locale)).not.toBe('');
    for (const platform of Object.keys(PLATFORMS).filter((p) => p === 'ios' || p === 'tvos')) {
      expect(readTexts(root, locale, platform).description).not.toBe('');
      for (const shots of readShots(root, locale, platform).values()) {
        expect(shots.length).toBeGreaterThan(2);
        expect(shots.length).toBeLessThanOrEqual(10);
      }
    }
  });
});
