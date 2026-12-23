import { describe, expect, it } from 'vitest';
import { AT_REST } from './at-rest';
import { cameraOf, placeOf } from './names';
import { type HouseName, NAMES } from './plan';
import type { Shape } from './view';

const isName = (name: string): name is HouseName => name in NAMES;

const percent = (name: HouseName, shape: Shape) => {
  const { x, y } = placeOf(name, shape, cameraOf(shape));
  return [Number((100 * x).toFixed(1)), Number((100 * y).toFixed(1))];
};

describe('placeOf', () => {
  it('finds every name where the still pictures have it', () => {
    const names = Object.keys(NAMES).filter(isName);

    const places = Object.fromEntries(
      names.map((name) => [name, { wide: percent(name, 'wide'), tall: percent(name, 'tall') }]),
    );

    expect(places).toEqual(AT_REST);
  });
});
