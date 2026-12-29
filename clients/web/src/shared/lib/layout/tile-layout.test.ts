import { describe, expect, it } from 'vitest';
import {
  breakTop,
  gridShape,
  reachOf,
  rowBounds,
  rowTop,
  rowWindow,
  tileCell,
  tileColumns,
  withBreaks,
} from '#web/shared/lib/layout/tile-layout';

const PITCH = 100;

describe('rowWindow', () => {
  it('mounts the rows the viewport covers, plus the overscan either side', () => {
    expect(rowWindow({ rows: 50, pitch: PITCH, top: -1000, viewport: 500, overscan: 2 })).toEqual({
      first: 8,
      count: 9,
    });
  });

  it('starts at the first row while the grid is still below the viewport', () => {
    expect(rowWindow({ rows: 50, pitch: PITCH, top: 300, viewport: 500, overscan: 2 })).toEqual({
      first: 0,
      count: 4,
    });
  });

  it('stops at the last row rather than running past the data', () => {
    expect(rowWindow({ rows: 10, pitch: PITCH, top: -900, viewport: 500, overscan: 2 })).toEqual({
      first: 7,
      count: 3,
    });
  });

  it('mounts nothing when the grid is scrolled far above the viewport', () => {
    expect(rowWindow({ rows: 10, pitch: PITCH, top: 4000, viewport: 500, overscan: 2 })).toEqual({
      first: 0,
      count: 0,
    });
  });

  it('mounts nothing for an empty grid', () => {
    expect(rowWindow({ rows: 0, pitch: PITCH, top: 0, viewport: 500, overscan: 2 })).toEqual({
      first: 0,
      count: 0,
    });
  });

  it('mounts a single row rather than dividing by a pitch of zero', () => {
    expect(rowWindow({ rows: 50, pitch: 0, top: 0, viewport: 500, overscan: 2 })).toEqual({
      first: 0,
      count: 1,
    });
  });
});

describe('tileColumns', () => {
  it('fits two tiles across a phone-width row', () => {
    expect(tileColumns(420)).toBe(2);
  });

  it('caps the cell at the catalogue card width, so a wide row gains columns', () => {
    expect(tileColumns(1600)).toBe(8);
  });

  it('never draws a cell wider than the catalogue card, whatever the width', () => {
    const rooms = Array.from({ length: 300 }, (_, step) => 300 + step * 7);

    const widest = Math.max(...rooms.map((room) => tileCell(room, tileColumns(room))));

    expect(widest).toBeLessThanOrEqual(208);
  });

  it('has no columns to give before the row has been measured', () => {
    expect(tileColumns(0)).toBe(0);
  });
});

describe('gridShape', () => {
  it('reserves the height its own rows add up to', () => {
    expect(gridShape(1046, 1045)).toEqual({
      columns: 5,
      cell: 194,
      pitch: 315,
      rows: 209,
      height: 65811,
    });
  });

  it('keeps the room of a caption under every poster', () => {
    const plain = gridShape(1046, 10);

    const captioned = gridShape(1046, 10, 48);

    expect([captioned.pitch, captioned.height]).toEqual([plain.pitch + 48, plain.height + 96]);
  });

  it('reserves nothing, and opens no window, before the row has been measured', () => {
    expect(gridShape(0, 1045)).toEqual({ columns: 0, cell: 0, pitch: 0, rows: 0, height: 0 });
    expect(rowWindow({ ...gridShape(0, 1045), top: 0, viewport: 900, overscan: 3 })).toEqual({
      first: 0,
      count: 0,
    });
  });

  it('reserves nothing for an empty library', () => {
    expect(gridShape(1046, 0)).toEqual({ columns: 0, cell: 0, pitch: 0, rows: 0, height: 0 });
  });
});

describe('rowBounds', () => {
  const geometry = { top: 100, bottom: 2000, columns: 4, pitch: PITCH, breaks: [] };

  it('places a tile by its row under the top of the grid', () => {
    expect(rowBounds(geometry, 9)).toEqual({ top: 300, bottom: 376 });
  });

  it('places a tile below every break laid across the grid above its row', () => {
    const laid = {
      ...geometry,
      breaks: [
        { at: 2, height: 500 },
        { at: 4, height: 300 },
      ],
    };

    const tops = [7, 8, 15, 16].map((index) => rowBounds(laid, index).top);

    expect(tops).toEqual([200, 800, 900, 1300]);
  });
});

describe('breaks across a grid', () => {
  const breaks = [
    { at: 2, height: 500 },
    { at: 10, height: 300 },
  ];

  it('open the room they take', () => {
    const shape = gridShape(1046, 100);

    expect(withBreaks(shape, breaks).height).toBe(shape.height + 800);
  });

  it('push the rows under them down and leave the rows above alone', () => {
    expect([1, 2, 10, 11].map((row) => rowTop(row, PITCH, breaks))).toEqual([100, 700, 1800, 1900]);
  });

  it('each start under the rows and the breaks above it', () => {
    const tops = breaks.map(({ at }, index) => breakTop(at, PITCH, breaks.slice(0, index)));

    expect(tops).toEqual([200, 1500]);
  });

  it('mount no row while a break fills the viewport', () => {
    const shown = rowWindow({
      rows: 50,
      pitch: PITCH,
      top: -250,
      viewport: 400,
      overscan: 0,
      breaks,
    });

    expect(shown.count).toBe(0);
  });

  it('mount the row above a break the viewport also shows', () => {
    const shown = rowWindow({
      rows: 50,
      pitch: PITCH,
      top: -150,
      viewport: 400,
      overscan: 0,
      breaks,
    });

    expect(shown).toEqual({ first: 1, count: 1 });
  });

  it('count the rows under a break from its far edge', () => {
    const shown = rowWindow({
      rows: 50,
      pitch: PITCH,
      top: -1000,
      viewport: 300,
      overscan: 0,
      breaks,
    });

    expect(shown).toEqual({ first: 5, count: 3 });
  });
});

describe('reachOf', () => {
  const place = { pitch: PITCH, viewport: 500, overscan: 2 };

  it('goes as far as the last row in view, and the overscan under it', () => {
    expect(reachOf({ ...place, top: -1000 })).toBe(16);
  });

  it('counts the rows under a break from its far edge', () => {
    expect(reachOf({ ...place, top: -1000, breaks: [{ at: 2, height: 500 }] })).toBe(11);
  });

  it('starts at the break the viewport ends in', () => {
    expect(reachOf({ ...place, top: 0, breaks: [{ at: 4, height: 500 }] })).toBe(6);
  });

  it('is the overscan alone before a row has a height', () => {
    expect(reachOf({ ...place, pitch: 0, top: 0 })).toBe(2);
  });
});
