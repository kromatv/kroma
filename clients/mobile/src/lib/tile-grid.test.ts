import { describe, expect, it } from 'vitest';
import { tileGrid } from './tile-grid';

describe('tileGrid', () => {
  it('sets two columns on a phone', () => {
    expect(tileGrid(342, 4)).toEqual({ columns: 2, width: 264 });
  });

  it('sets more columns where the room allows', () => {
    expect(tileGrid(700, 6).columns).toBe(5);
  });

  it('never sets more columns than there are tiles', () => {
    expect(tileGrid(1000, 2)).toEqual({ columns: 2, width: 264 });
  });

  it('keeps one column in a room narrower than a tile', () => {
    expect(tileGrid(80, 3)).toEqual({ columns: 1, width: 120 });
  });
});
