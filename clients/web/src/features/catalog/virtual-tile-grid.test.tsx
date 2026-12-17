// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gridGeometry, VirtualTileGrid } from '#web/features/catalog/virtual-tile-grid.component';

afterEach(() => {
  cleanup();
});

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

const rowTop = (id: string) => screen.getByText(id).parentElement?.style.top;

class QuietResizeObserver {
  observe = vi.fn();
  disconnect = vi.fn();
}

describe('VirtualTileGrid', () => {
  it('lays an insert across it and pushes the rows under it down', () => {
    vi.stubGlobal('ResizeObserver', QuietResizeObserver);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1046);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(500);
    const titles = Array.from({ length: 40 }, (_, n) => `t${n}`);

    const { container } = render(
      <VirtualTileGrid
        data={titles}
        keyOf={(id) => id}
        renderItem={(id) => <span>{id}</span>}
        inserts={() => [{ key: 'band', row: 2, node: <p>band</p> }]}
      />,
    );

    expect(container.querySelector<HTMLElement>('[data-tile-pitch]')?.dataset.tileBreaks).toBe(
      '2:500',
    );
    expect([
      rowTop('t5'),
      screen.getByText('band').parentElement?.style.top,
      rowTop('t10'),
    ]).toEqual(['315px', '630px', '1130px']);
  });
});
