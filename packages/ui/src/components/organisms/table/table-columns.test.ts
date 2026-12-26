import { expect, it } from 'vitest';
import { lastDrawn } from './table-columns';

it('ends a row at the last column the window has room for', () => {
  expect(lastDrawn([{}, {}, { from: 'lg' }], 3, 0)).toBe(1);
});
