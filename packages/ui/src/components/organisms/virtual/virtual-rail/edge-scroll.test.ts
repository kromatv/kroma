import { describe, expect, it } from 'vitest';
import { edgeScrollOffset, fitPitch, horizontalInset, startInset } from './edge-scroll';

/** A row of 200 tiles, 200px pitch, showing 5 at a time, one tile of margin. */
const ROW = { itemSize: 200, viewport: 1000, count: 200, margin: 200 };
const at = (offset: number, index: number) => edgeScrollOffset({ ...ROW, offset, index });

describe('edgeScrollOffset', () => {
  it('leaves the row alone while the selection is in the middle', () => {
    // Offset 0 shows items 0..4; selecting 1, 2 or 3 keeps a margin on both sides.
    expect(at(0, 1)).toBe(0);
    expect(at(0, 2)).toBe(0);
    expect(at(0, 3)).toBe(0);
  });

  it('scrolls as the selection comes within a margin of the right edge', () => {
    // Item 4 ends at 1000, flush with the right edge.
    expect(at(0, 4)).toBe(200);
    expect(at(200, 5)).toBe(400);
  });

  it('scrolls as the selection comes within a margin of the left edge', () => {
    // Offset 1000 shows items 5..9; 7 and 6 are comfortable, 5 touches the margin.
    expect(at(1000, 7)).toBe(1000);
    expect(at(1000, 6)).toBe(1000);
    expect(at(1000, 5)).toBe(800);
    expect(at(800, 4)).toBe(600);
  });

  it('is symmetric: walking out and back returns to where it started', () => {
    let offset = 0;
    for (let index = 0; index <= 12; index++) {
      offset = at(offset, index);
    }
    for (let index = 12; index >= 0; index--) {
      offset = at(offset, index);
    }
    expect(offset).toBe(0);
  });

  it('never scrolls past either end', () => {
    expect(at(0, 0)).toBe(0);
    const last = ROW.count - 1;
    const end = ROW.count * ROW.itemSize - ROW.viewport;
    expect(at(end, last)).toBe(end);
    expect(at(end, last)).toBeLessThanOrEqual(end);
  });

  it('centres the selection when the row is too narrow for the margins', () => {
    const narrow = { itemSize: 200, viewport: 300, count: 20, margin: 200 };
    expect(edgeScrollOffset({ ...narrow, offset: 0, index: 5 })).toBe(950);
  });

  it('has nothing to say before the row is measured', () => {
    expect(edgeScrollOffset({ ...ROW, viewport: 0, offset: 0, index: 4 })).toBe(0);
  });
});

describe('fitPitch', () => {
  it('fits whole tiles into the row', () => {
    expect(fitPitch(196, 390)).toBe(195);
    expect(390 / fitPitch(196, 390)).toBe(2);
    expect(fitPitch(196, 700)).toBeCloseTo(175, 6);
    expect(700 / fitPitch(196, 700)).toBe(4);
  });

  it('leaves a row that already fits alone', () => {
    expect(fitPitch(200, 1000)).toBe(200);
  });

  it('never goes below one tile per row', () => {
    expect(fitPitch(400, 300)).toBe(300);
  });

  it('has nothing to fit before the row is measured', () => {
    expect(fitPitch(196, 0)).toBe(196);
  });
});

describe('whole pixels', () => {
  it('never returns a fractional offset, whatever the strip', () => {
    // 683 over three is 227.667, and a fraction of a pixel draws a seam.
    const pitch = fitPitch(196, 683);
    expect(pitch).toBe(227);
    const row = { itemSize: pitch, viewport: 683, count: 400, margin: pitch };
    for (let index = 0; index < 30; index += 1) {
      const offset = edgeScrollOffset({ ...row, offset: 264.179, index });
      expect(Number.isInteger(offset)).toBe(true);
    }
  });
});

describe('the pitch grid', () => {
  it('fits a whole number of pitches into the row, so the ends land flush', () => {
    const pitch = fitPitch(196, 1400);
    expect(pitch).toBe(200);
    expect(1400 % pitch).toBe(0);
    for (const width of [683, 691, 1237, 999, 561]) {
      expect(Number.isInteger(fitPitch(196, width))).toBe(true);
    }
  });

  it('keeps every offset it produces on that grid', () => {
    const pitch = fitPitch(196, 1400);
    const row = { itemSize: pitch, viewport: 1400, count: 400, margin: pitch };
    for (let index = 0; index < 40; index += 1) {
      const offset = edgeScrollOffset({ ...row, offset: index * pitch, index });
      expect(offset % pitch).toBe(0);
      expect(Number.isInteger(offset)).toBe(true);
    }
  });

  it('leaves an off-grid offset off the grid, which is why the rail snaps it', () => {
    const pitch = fitPitch(196, 1400);
    const row = { itemSize: pitch, viewport: 1400, count: 400, margin: pitch };
    const stale = 43 * pitch + 37;
    expect(edgeScrollOffset({ ...row, offset: stale, index: 46 })).toBe(stale);
  });
});

describe('horizontalInset', () => {
  it('is nothing when the content has no padding to spend', () => {
    expect(horizontalInset(undefined)).toBe(0);
    expect(horizontalInset({})).toBe(0);
    expect(horizontalInset({ paddingVertical: 20 })).toBe(0);
  });

  it('counts both sides of the shorthand', () => {
    expect(horizontalInset({ paddingHorizontal: 4 })).toBe(8);
  });

  it('lets a longhand win over the shorthand, as React Native does', () => {
    expect(horizontalInset({ paddingHorizontal: 4, paddingStart: 16 })).toBe(20);
    expect(horizontalInset({ paddingStart: 10, paddingEnd: 6 })).toBe(16);
    expect(horizontalInset({ paddingLeft: 10, paddingRight: 6 })).toBe(16);
  });

  it('ignores a length it cannot turn into a number rather than guessing', () => {
    expect(horizontalInset({ paddingHorizontal: '5%' })).toBe(0);
  });

  it('leaves the tiles a strip the pitch divides exactly', () => {
    // 1400 less 4 px of padding on each side.
    const strip = 1400 - horizontalInset({ paddingHorizontal: 4 });
    expect(strip).toBe(1392);
    const pitch = fitPitch(196, strip);
    expect(Number.isInteger(pitch)).toBe(true);
    const columns = Math.round(strip / pitch);
    expect(strip - columns * pitch).toBeGreaterThanOrEqual(0);
    expect(strip - columns * pitch).toBeLessThan(columns);
  });
});

describe('startInset', () => {
  it('is nothing when the content has no padding before its first tile', () => {
    expect(startInset(undefined)).toBe(0);
    expect(startInset({ paddingEnd: 12 })).toBe(0);
  });

  it('counts one side of the shorthand, and lets the longhand win over it', () => {
    expect(startInset({ paddingHorizontal: 4 })).toBe(4);
    expect(startInset({ paddingHorizontal: 4, paddingStart: 16 })).toBe(16);
  });

  it.each([
    ['ltr', 47],
    ['rtl', 16],
  ] as const)('reads the side a %s row starts on where the padding is physical', (dir, room) => {
    expect(startInset({ paddingLeft: 47, paddingRight: 16 }, dir)).toBe(room);
  });
});
