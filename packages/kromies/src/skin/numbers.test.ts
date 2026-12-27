import { expect, it } from 'vitest';
import { numberAt } from './numbers';

it('reads a list at a place, and nothing past its end', () => {
  expect([0, 1, 2].map((place) => numberAt([5, 7], place))).toEqual([5, 7, 0]);
});
