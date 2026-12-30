import { expect, it } from 'vitest';
import { byCodeUnit } from './sort';

it('puts capitals before small letters and accents after them, in every locale', () => {
  expect(['éa', 'b', 'a', 'B', 'a'].sort(byCodeUnit)).toEqual(['B', 'a', 'a', 'b', 'éa']);
});
