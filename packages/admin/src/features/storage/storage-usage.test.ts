import { describe, expect, it } from 'vitest';
import { percentUsed } from './storage-usage';

describe('percentUsed', () => {
  it('says how full a disk is, in whole percent', () => {
    expect(percentUsed({ usedBytes: 1, totalBytes: 3 })).toBe(33);
    expect(percentUsed({ usedBytes: 3, totalBytes: 3 })).toBe(100);
  });

  it('says nothing is used on a disk of no size', () => {
    expect(percentUsed({ usedBytes: 5, totalBytes: 0 })).toBe(0);
  });
});
