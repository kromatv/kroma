import { expect, it } from 'vitest';
import { letterKeys } from './apple-tv';

it('goes along the line of letters from where the last one left it', () => {
  expect(letterKeys('cab').join(' ')).toBe('Right Right Enter Left Left Enter Right Enter');
});

it('finds the space before the letters and the correction after them', () => {
  const keys = letterKeys('z\b ');

  expect(keys.filter((key) => key === 'Right')).toHaveLength(26);
  expect(keys.filter((key) => key === 'Left')).toHaveLength(27);
  expect(keys.filter((key) => key === 'Enter')).toHaveLength(3);
});
