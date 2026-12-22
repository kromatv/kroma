import { describe, expect, it } from 'vitest';
import { gridGeometry, type TileSpec } from './grid-geometry';

const TILE: TileSpec = {
  width: 1000,
  px: 0,
  columns: undefined,
  min: undefined,
  itemHeight: undefined,
  ratio: 1.5,
  gap: 20,
  rowGap: 10,
};

describe('gridGeometry', () => {
  it('fits as many tiles as the room allows at their narrowest', () => {
    const { count, cell } = gridGeometry({ ...TILE, min: 230 });

    expect(count).toBe(4);
    expect(cell).toBe(235);
  });

  it('keeps the inset out of the room on both sides', () => {
    const { count, cell } = gridGeometry({ ...TILE, min: 230, px: 100 });

    expect(count).toBe(3);
    expect(cell).toBe(253);
  });

  it('takes a fixed column count over the narrowest tile', () => {
    expect(gridGeometry({ ...TILE, min: 230, columns: 2 }).count).toBe(2);
  });

  it('draws one column when it is told neither, or told none', () => {
    expect(gridGeometry(TILE).count).toBe(1);
    expect(gridGeometry({ ...TILE, columns: 0, min: 230 }).count).toBe(1);
  });

  it('has no cell while there is no width, however large the inset', () => {
    expect(gridGeometry({ ...TILE, columns: 1, width: 0, px: 64 }).cell).toBe(0);
  });

  it('sets the rows apart by a tile and the gap between rows', () => {
    expect(gridGeometry({ ...TILE, columns: 4 }).pitch).toBe(363);
  });

  it('takes a stated tile height over the ratio', () => {
    expect(gridGeometry({ ...TILE, columns: 4, itemHeight: 90 }).pitch).toBe(100);
    expect(gridGeometry({ ...TILE, columns: 4, itemHeight: 0 }).pitch).toBe(10);
  });
});
