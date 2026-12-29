import { describe, expect, it } from 'vitest';
import { groupsOf, wholeGroupsOf } from './groups';

describe('groupsOf', () => {
  it('keeps their order, the last one short', () => {
    expect(groupsOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(groupsOf([], 2)).toEqual([]);
  });
});

describe('wholeGroupsOf', () => {
  it('leaves out a last group that is not full', () => {
    expect(wholeGroupsOf([1, 2, 3, 4, 5], 2)).toEqual([
      [1, 2],
      [3, 4],
    ]);
    expect(wholeGroupsOf([1, 2, 3, 4], 2)).toHaveLength(2);
  });

  it('keeps the only one, however short', () => {
    expect(wholeGroupsOf([1], 2)).toEqual([[1]]);
    expect(wholeGroupsOf([], 2)).toEqual([]);
  });
});
