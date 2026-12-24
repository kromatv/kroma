import { describe, expect, it } from 'vitest';
import { tabAfter } from './tab-after';

const IDS = ['menu', 'page', 'row'];
const after = (value: string, key: string) => tabAfter(IDS, value, { key, isMirrored: false });
const mirrored = (value: string, key: string) => tabAfter(IDS, value, { key, isMirrored: true });

describe('tabAfter', () => {
  it('goes to the next choice and back, around the ends', () => {
    expect(after('menu', 'ArrowRight')).toBe('page');
    expect(after('row', 'ArrowDown')).toBe('menu');
    expect(after('menu', 'ArrowLeft')).toBe('row');
    expect(after('page', 'ArrowUp')).toBe('menu');
  });

  it('follows the page when it reads from right to left', () => {
    expect(mirrored('menu', 'ArrowLeft')).toBe('page');
    expect(mirrored('page', 'ArrowRight')).toBe('menu');
    expect(mirrored('menu', 'ArrowDown')).toBe('page');
  });

  it('leaves every other key alone', () => {
    expect(after('menu', 'Enter')).toBeUndefined();
  });
});
