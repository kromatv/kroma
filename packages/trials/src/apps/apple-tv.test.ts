import { expect, it } from 'vitest';
import { letterKeys } from './apple-tv';

it('goes along the line of letters from where the last one left it', () => {
  expect(letterKeys('cab').join(' ')).toBe('Right Right Enter Left Left Enter Right Enter');
});
