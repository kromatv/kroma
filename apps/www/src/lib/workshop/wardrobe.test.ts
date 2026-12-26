import { Kromie, type Mood, type MoveName } from '@kromatv/kromies';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { PARTS } from './racks';
import { another, FIRST, isInASeat, type Outfit, WHO, wornIn, written } from './wardrobe';

const BARE = { ...FIRST, head: '', hand: '' } as const;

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

  it('writes what it juggles in place of what it holds', () => {
    expect(written({ ...FIRST, move: 'juggle' })).toBe(
      [
        '<Kromie.Root who="coco" mood="joy" move="juggle">',
        '  <Kromie.Cap />',
        '  <Kromie.Juggled>',
        '    <Ball />',
        '    <Ball />',
        '    <Ball />',
        '  </Kromie.Juggled>',
        '</Kromie.Root>',
      ].join('\n'),
    );
  });

  it('closes itself when it wears nothing', () => {
    expect(written(BARE)).toBe('<Kromie.Root who="coco" mood="joy" move="wave" />');
  });
});

describe('Outfit', () => {
  it('leaves out no mood and no move', () => {
    expectTypeOf<Outfit['mood']>().toEqualTypeOf<Mood>();
    expectTypeOf<Outfit['move']>().toEqualTypeOf<MoveName>();
  });

  it('leaves out nothing that a Kromie can wear or hold', () => {
    const onARack = new Set<string>(Object.values(PARTS).flat());

    expect(Object.keys(Kromie).filter((part) => !onARack.has(part))).toEqual([
      'Stage',
      'Set',
      'Lights',
      'Root',
      'Juggled',
      'Halo',
    ]);
  });
});

describe('isInASeat', () => {
  it.each([
    ['lounge', true],
    ['nap', true],
    ['sit', false],
    ['wave', false],
  ] as const)('of someone who does %s is %s', (move, isSeated) => {
    expect(isInASeat({ ...FIRST, move })).toBe(isSeated);
  });
});

describe('wornIn', () => {
  it('leaves the laptop out where an armchair takes its place', () => {
    const typing = { ...BARE, hand: 'Laptop' } as const;

    expect(wornIn({ ...typing, move: 'think' })).toEqual(['Laptop']);
    expect(wornIn({ ...typing, move: 'nap' })).toEqual([]);
    expect(wornIn({ ...typing, move: 'nap', hand: 'Mug' })).toEqual(['Mug']);
  });
});

describe('another', () => {
  it('can wear nothing at all', () => {
    expect(wornIn(another(() => 0))).toEqual([]);
  });

  it('can wear the last thing of each rack', () => {
    const last = another(() => 0.999);

    expect(last.who).toBe(WHO.at(-1));
    expect(wornIn(last)).toEqual(['Headphones', 'Shades', 'Cape', 'Wand', 'Steam']);
  });

  it('is the first one again past the end of the racks', () => {
    expect(another(() => 1)).toEqual(FIRST);
  });

  it('leaves it to chance when it is not told how', () => {
    expect(WHO).toContain(another().who);
  });
});
