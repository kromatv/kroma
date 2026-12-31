import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FIRST_ICON, OTHER_ICONS } from '../src/icons.ts';
import { artOf } from './art.ts';

const IconFile = z.object({
  groups: z.array(z.object({ layers: z.array(z.object({ 'image-name': z.string() })) })),
});

const IPHONE = {
  'ios@2x.png': [167, 167],
  'ios@3x.png': [228, 228],
  'ios-tinted@2x.png': [167, 167],
  'ios-tinted@3x.png': [228, 228],
};

const TELEVISION = {
  'tv-front.png': [400, 240],
  'tv-front@2x.png': [800, 480],
  'tv-back.png': [400, 240],
  'tv-back@2x.png': [800, 480],
};

const ALL = [FIRST_ICON, ...OTHER_ICONS];

function pngSize(path: string): [width: number, height: number] {
  const header = readFileSync(path);
  return [header.readUInt32BE(16), header.readUInt32BE(20)];
}

function sizesOf(icon: string, files: object) {
  return Object.fromEntries(Object.keys(files).map((file) => [file, pngSize(artOf(icon, file))]));
}

function layersOf(icon: string): string[] {
  const file = JSON.parse(readFileSync(artOf(icon, `${icon}.icon/icon.json`), 'utf8'));
  return IconFile.parse(file).groups.flatMap(({ layers }) =>
    layers.map((layer) => layer['image-name']),
  );
}

describe('the art of the icons', () => {
  it('gives an iPhone every layer the first icon names, and no other', () => {
    const drawn = readdirSync(artOf(FIRST_ICON, `${FIRST_ICON}.icon/Assets`));

    expect(layersOf(FIRST_ICON).sort()).toEqual(drawn.sort());
  });

  it.each(OTHER_ICONS)('draws %s at the size of an iPhone and of an iPad', (icon) => {
    expect(sizesOf(icon, IPHONE)).toEqual(IPHONE);
  });

  it.each(ALL)('draws %s at the two sizes of an Apple TV', (icon) => {
    expect(sizesOf(icon, TELEVISION)).toEqual(TELEVISION);
  });

  it('has a folder for each icon and no other', () => {
    expect(readdirSync(join(artOf(FIRST_ICON, '.'), '..')).sort()).toEqual([...ALL].sort());
  });

  it.each(OTHER_ICONS)('draws %s for Android, in one colour too', (icon) => {
    const files = ['flat', 'foreground', 'background', 'monochrome'];

    expect(files.filter((file) => !existsSync(artOf(icon, `android-${file}.webp`)))).toEqual([]);
    expect(existsSync(artOf(icon, 'tv-banner.webp'))).toBe(true);
  });
});
