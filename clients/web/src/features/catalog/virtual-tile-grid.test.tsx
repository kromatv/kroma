import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridInsert } from '#web/features/catalog/use-grid-breaks.hook';
import { gridGeometry, VirtualTileGrid } from '#web/features/catalog/virtual-tile-grid.component';

function page(breaks?: string): HTMLElement {
  const grid = document.createElement('div');
  grid.dataset.tileColumns = '4';
  grid.dataset.tilePitch = '300';
  if (breaks !== undefined) {
    grid.dataset.tileBreaks = breaks;
  }
  grid.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 100, width: 800, height: 2000 });
  const root = document.createElement('div');
  root.append(grid);
  return root;
}

describe('gridGeometry', () => {
  it('measures the one grid of a page', () => {
    expect(gridGeometry(page(''))).toEqual({
      top: 100,
      bottom: 2100,
      columns: 4,
      pitch: 300,
      breaks: [],
    });
  });

  it('reads what is laid across the grid, in its order', () => {
    expect(gridGeometry(page('2:540,10:320'))?.breaks).toEqual([
      { at: 2, height: 540 },
      { at: 10, height: 320 },
    ]);
  });

  it('has nothing to measure before the grid is laid out', () => {
    const root = page();
    root.querySelector<HTMLElement>('[data-tile-pitch]')?.setAttribute('data-tile-pitch', '0');

    expect([gridGeometry(root), gridGeometry(null)]).toEqual([null, null]);
  });
});

const topOf = (text: string) => screen.queryByText(text)?.parentElement?.style.top;

class QuietResizeObserver {
  observe = vi.fn();
  disconnect = vi.fn();
}

const TITLES = Array.from({ length: 80 }, (_, n) => `t${n}`);

function showGrid(inserts: GridInsert[]) {
  vi.stubGlobal('ResizeObserver', QuietResizeObserver);
  vi.stubGlobal('innerHeight', 600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1046);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(500);
  const { container } = render(
    <VirtualTileGrid
      data={TITLES}
      keyOf={(id) => id}
      renderItem={(id) => <span>{id}</span>}
      inserts={() => inserts}
    />,
  );
  const grid = container.querySelector<HTMLElement>('[data-tile-pitch]');
  return () => grid?.dataset.tileBreaks;
}

const nextFrame = () => {
  act(() => {
    vi.advanceTimersToNextFrame();
  });
};

describe('VirtualTileGrid', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('lays an insert across it and pushes the rows under it down', () => {
    const breaks = showGrid([{ key: 'band', row: 1, node: <p>band</p> }]);
    nextFrame();

    expect(breaks()).toBe('1:500');
    expect(['t0', 'band', 't5'].map(topOf)).toEqual(['0px', '315px', '815px']);
  });

  it('draws the rows in view first, then one more of those around them a frame', () => {
    showGrid([]);

    const rows = ['t5', 't10', 't15', 't20', 't25'];
    const drawn = [0, 1, 2, 3, 4].map((frame) => {
      if (frame > 0) {
        nextFrame();
      }
      return rows.filter((id) => topOf(id));
    });

    expect(drawn).toEqual([
      ['t5'],
      ['t5', 't10'],
      ['t5', 't10', 't15'],
      ['t5', 't10', 't15', 't20'],
      ['t5', 't10', 't15', 't20'],
    ]);
  });

  it('draws no insert the reader is far from, and keeps its place', () => {
    const breaks = showGrid([{ key: 'far', row: 12, node: <p>far</p> }]);
    nextFrame();
    nextFrame();
    nextFrame();

    expect(screen.queryByText('far')).toBeNull();
    expect(breaks()).toBe('12:315');
  });
});
