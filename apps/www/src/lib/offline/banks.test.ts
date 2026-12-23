import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { TIME } from '#site/lib/scene/time';
import { BANKS, bankMaterial } from './banks';
import { cabinMaterial, LAYERS, READER } from './cabin';
import { skyMaterial } from './sky';

const valuesOf = (of: 'speed' | 'wide' | 'below' | 'air') => BANKS.map((bank) => bank[of]);
const upwards = (numbers: number[]) => [...numbers].sort((a, b) => a - b);

describe('the clouds outside', () => {
  it.each(['speed', 'wide', 'below'] as const)('have more %s the nearer they are', (of) => {
    expect(valuesOf(of)).toEqual(upwards(valuesOf(of)));
  });

  it('are seen through less air the nearer they are', () => {
    expect(valuesOf('air').map((air) => -air)).toEqual(upwards(valuesOf('air').map((air) => -air)));
  });

  it('move with the clock of the page, like the sky', () => {
    const bank = { of: 2, wide: 0.3, below: 0.02, speed: 0.004, air: 0.5 };

    const { uTime, uBank } = bankMaterial(new Texture(), bank).uniforms;

    expect(uTime).toBe(TIME);
    expect(uBank?.value).toEqual([0.3, 0.02, 0.004, 0.5]);
    expect(skyMaterial().uniforms.uTime).toBe(TIME);
  });
});

describe('cabinMaterial', () => {
  it('lays each layer of the picture on its shape, from where it was drawn', () => {
    const picture = new Texture();

    const places = LAYERS.map((layer) => cabinMaterial(picture, layer).uniforms);

    expect(new Set(places.map(({ uWhere }) => String(uWhere?.value))).size).toBe(LAYERS.length);
    for (const { uReader, uAhead, uUp } of places) {
      expect(uReader?.value).toEqual(READER);
      expect(uAhead?.value.dot(uUp?.value)).toBeCloseTo(0, 5);
    }
  });
});
