import { describe, expect, it } from 'vitest';
import { BREAKPOINTS } from '#ui/core/tokens';
import {
  floorSpecs,
  measuredColumns,
  sameShares,
  sharedBoxes,
  sharesOf,
  shownColumns,
} from './column-shares';
import type { GridColumn } from './table-columns';

const column = (given: Partial<GridColumn> = {}): GridColumn => ({ heading: 0, ...given });

const floorOf = (given: Partial<GridColumn>) => floorSpecs([column(given)], [0])[0]?.minSize;

describe('shownColumns', () => {
  it('leaves out a column the window is too narrow for', () => {
    const columns = [column(), column({ from: 'lg' }), column()];
    const large = BREAKPOINTS.indexOf('lg');

    expect(shownColumns(columns, large - 1)).toEqual([0, 2]);
    expect(shownColumns(columns, large)).toEqual([0, 1, 2]);
  });
});

describe('floorSpecs', () => {
  it('stops a column at the least width it states', () => {
    expect(floorOf({ min: 240, width: 300 })).toBe('240px');
  });

  it('takes a stated width of nothing at its word', () => {
    expect(floorOf({ min: 0, width: 300 })).toBe('0px');
    expect(floorOf({ width: 0 })).toBe('0px');
  });

  it('stops a narrow fixed column at its own width', () => {
    expect(floorOf({ width: 20 })).toBe('20px');
  });

  it('stops every other column at the same floor', () => {
    expect(floorOf({})).toBe('56px');
    expect(floorOf({ width: 900 })).toBe('56px');
  });

  it('never stops a column below what its heading needs', () => {
    expect(floorOf({ min: 40, heading: 130 })).toBe('130px');
  });

  it('gives one floor per column on screen, in their order', () => {
    const columns = [column({ min: 100 }), column({ min: 200 }), column({ min: 300 })];

    expect(floorSpecs(columns, [0, 2])).toEqual([{ minSize: '100px' }, { minSize: '300px' }]);
  });
});

describe('measuredColumns', () => {
  it('adds up the columns on screen and counts an unmeasured one as nothing', () => {
    expect(measuredColumns([100, 50, 300], [0, 2, 3])).toEqual({
      widths: [100, 300, 0],
      room: 400,
    });
  });
});

describe('sharesOf', () => {
  it('says what part of the room each column takes, out of a hundred', () => {
    expect(sharesOf({ widths: [100, 300], room: 400 })).toEqual([25, 75]);
  });
});

describe('sameShares', () => {
  it('tells apart shares that differ in one column or in how many there are', () => {
    expect(sameShares([25, 75], [25, 75])).toBe(true);
    expect(sameShares([25, 75], [25, 74])).toBe(false);
    expect(sameShares([25], [25, 75])).toBe(false);
  });
});

describe('sharedBoxes', () => {
  it('gives each column its share, and nothing to one that is not on screen', () => {
    const boxes = sharedBoxes([column(), column(), column()], [0, 2], [40, 60]);

    expect(boxes.map((box) => box.flexBasis)).toEqual(['40%', '0%', '60%']);
  });

  it('lets a column shrink to its floor and never grow past its share', () => {
    const columns = [column({ min: 80, heading: 20 }), column({ heading: 90 }), column()];

    expect(sharedBoxes(columns, [0, 1, 2], [40, 40, 20])).toEqual([
      { flexGrow: 0, flexShrink: 1, flexBasis: '40%', minWidth: 80 },
      { flexGrow: 0, flexShrink: 1, flexBasis: '40%', minWidth: 90 },
      { flexGrow: 0, flexShrink: 1, flexBasis: '20%', minWidth: 0 },
    ]);
  });
});
