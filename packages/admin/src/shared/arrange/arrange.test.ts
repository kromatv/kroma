import { expect, it } from 'vitest';
import { hiddenAfter, movedBy } from '#admin/shared/arrange/arrange';

it('moves one line past its neighbour and leaves the others where they were', () => {
  const ids = ['a', 'b', 'c', 'd'];

  expect(movedBy(ids, { from: 1, by: 1 })).toEqual(['a', 'c', 'b', 'd']);
  expect(movedBy(ids, { from: 3, by: -1 })).toEqual(['a', 'b', 'd', 'c']);
});

it('hides a line once and shows it again', () => {
  expect(hiddenAfter(['a'], { id: 'a', shown: false })).toEqual(['a']);
  expect(hiddenAfter(['a', 'b'], { id: 'a', shown: true })).toEqual(['b']);
});
