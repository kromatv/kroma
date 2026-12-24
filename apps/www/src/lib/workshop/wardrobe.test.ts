import { Kromie } from '@kromatv/kromies';
import { describe, expect, it } from 'vitest';
import { another, FIRST, RACKS, WHO, wornIn, written } from './wardrobe';

const BARE = { ...FIRST, head: '', face: '', hand: '' } as const;

describe('written', () => {
  it('writes what it wears inside it, one on each line', () => {
    expect(written({ ...FIRST, face: 'Glasses' })).toBe(
      [
        '<Kromie.Root who="coco" mood="joy" move="wave">',
        '  <Kromie.Cap />',
        '  <Kromie.Glasses />',
        '  <Kromie.Popcorn />',
        '</Kromie.Root>',
      ].join('\n'),
    );
  });

  it('writes the only thing it wears inside it too', () => {
    expect(written({ ...BARE, head: 'Bow' })).toBe(
      '<Kromie.Root who="coco" mood="joy" move="wave">\n  <Kromie.Bow />\n</Kromie.Root>',
    );
  });

  it('closes itself when it wears nothing', () => {
    expect(written(BARE)).toBe('<Kromie.Root who="coco" mood="joy" move="wave" />');
  });
});

describe('RACKS', () => {
  it('holds only what a Kromie has a part for', () => {
    const parts = [...RACKS.head, ...RACKS.face, ...RACKS.hand];

    expect(parts.filter((part) => typeof Kromie[part] !== 'function')).toEqual([]);
  });
});

describe('another', () => {
  it('can wear nothing at all', () => {
    expect(wornIn(another(() => 0))).toEqual([]);
  });

  it('can wear the last thing of each rack', () => {
    const last = another(() => 0.999);

    expect(last.who).toBe(WHO.at(-1));
    expect(wornIn(last)).toEqual(['Headphones', 'BowTie', 'Laptop']);
  });

  it('leaves it to chance when it is not told how', () => {
    expect(WHO).toContain(another().who);
  });
});
