import { describe, expect, it } from 'vitest';
import { groupsOf } from './groups';

describe('groupsOf', () => {
  it('keeps their order, the last one short', () => {
    expect(groupsOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(groupsOf([], 2)).toEqual([]);
  });
});
