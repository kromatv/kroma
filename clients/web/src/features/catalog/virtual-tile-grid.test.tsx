// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { gridGeometry } from '#web/features/catalog/virtual-tile-grid.component';

interface Run {
  count: number;
  top: number;
  bottom: number;
}

function grid({ count, top, bottom }: Run): HTMLElement {
  const el = document.createElement('div');
  el.dataset.tileColumns = '4';
  el.dataset.tilePitch = '300';
  el.dataset.tileCount = String(count);
  el.getBoundingClientRect = () =>
    DOMRect.fromRect({ x: 0, y: top, width: 800, height: bottom - top });
  return el;
}

function page(...runs: Run[]): HTMLElement {
  const root = document.createElement('div');
  root.append(...runs.map(grid));
  return root;
}

describe('gridGeometry', () => {
  it('measures the one grid of a page', () => {
    expect(gridGeometry(page({ count: 8, top: 100, bottom: 700 }))).toEqual({
      top: 100,
      bottom: 700,
      columns: 4,
      pitch: 300,
      rest: undefined,
    });
  });

  it('measures a grid split by a section as one, its second run in rest', () => {
    const root = page({ count: 8, top: 100, bottom: 700 }, { count: 12, top: 1200, bottom: 2100 });

    expect(gridGeometry(root)).toMatchObject({
      top: 100,
      bottom: 2100,
      rest: { from: 8, top: 1200 },
    });
  });

  it('leaves out a run that holds no tile', () => {
    const root = page({ count: 6, top: 100, bottom: 700 }, { count: 0, top: 1200, bottom: 1200 });

    expect(gridGeometry(root)).toMatchObject({ bottom: 700, rest: undefined });
  });

  it('has nothing to measure before the grid is laid out', () => {
    const root = page({ count: 0, top: 0, bottom: 0 });

    expect([gridGeometry(root), gridGeometry(null)]).toEqual([null, null]);
  });
});
