import { expect, it } from 'vitest';
import { SavedIcon } from './wire';

it.each([
  ['', false],
  ['<svg/>', true],
  ['x'.repeat(64 * 1024 + 1), false],
])('takes an icon a registry would list: %.10s', (svg, taken) => {
  expect(SavedIcon.safeParse({ svg }).success).toBe(taken);
});
