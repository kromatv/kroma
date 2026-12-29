import { act, render } from '@testing-library/react';
import { createRef, StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { ScrolledReport } from '#ui/lib/scroll/scrolled-report';
import { contentRoot, layout, onScreen, wearsRing } from '#ui/testing';
import { VirtualGrid } from './virtual-grid.component';
import type { GridHandle, VirtualGridProps } from './virtual-grid-props';

const ROW = 100;
const SCREENFUL = 4;

const report = vi.fn();
const reachedEnd = vi.fn();

const tile = (label: string) => (
  <Focusable label={label} style={{ height: ROW }}>
    {null}
  </Focusable>
);

const grid = (rows: number, over: Partial<VirtualGridProps<number>> = {}) => (
  <StrictMode>
    {onScreen(
      <ScrolledReport value={report}>
        <VirtualGrid
          data={Array.from({ length: rows }, (_, at) => at)}
          columns={1}
          itemHeight={ROW}
          gap={0}
          width={500}
          initialIndex={0}
          onEndReached={reachedEnd}
          renderItem={(row) => tile(`row ${row}`)}
          {...over}
        />
      </ScrolledReport>,
      { remote: true },
    )}
  </StrictMode>
);

function open(rows: number, over: Partial<VirtualGridProps<number>> = {}) {
  const view = render(grid(rows, over));
  const viewport = contentRoot(view.container);
  layout(viewport, { width: 500, height: ROW * SCREENFUL });
  const wheel = (deltaY: number) =>
    act(() => {
      viewport.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
    });
  return { viewport, wheel, update: (next: typeof over) => view.rerender(grid(rows, next)) };
}

function pressDown(times: number) {
  for (let step = 0; step < times; step += 1) {
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
  }
}

const names = () =>
  [...document.querySelectorAll<HTMLElement>('[role="button"]')].map((el) => ({
    name: el.getAttribute('aria-label'),
    ringed: wearsRing(el),
  }));
const ringed = () => names().flatMap(({ name, ringed: on }) => (on ? [name] : []));
const mounted = () => names().map(({ name }) => name);

describe('a grid that reaches its end', () => {
  it('asks for more once three rows are left, and not before', () => {
    open(20);

    pressDown(15);
    expect(reachedEnd).not.toHaveBeenCalled();

    pressDown(1);
    expect(reachedEnd).toHaveBeenCalled();
  });

  it('asks nothing while it holds a single row', () => {
    open(1);

    expect(reachedEnd).not.toHaveBeenCalled();
  });

  it('asks as soon as it opens on a list as short as what is left', () => {
    open(2);

    expect(reachedEnd).toHaveBeenCalled();
  });
});

describe('a grid that leaves its first rows', () => {
  it('tells the page once the strip has moved, and again when it is back', () => {
    const { wheel } = open(20);
    expect(report).toHaveBeenLastCalledWith(false);

    pressDown(SCREENFUL);
    expect(report).toHaveBeenLastCalledWith(true);

    wheel(-ROW * 20);
    expect(report).toHaveBeenLastCalledWith(false);
  });

  it('tells its own listener and the page', () => {
    const onScrolledChange = vi.fn();
    open(20, { onScrolledChange });

    pressDown(SCREENFUL);

    expect(onScrolledChange).toHaveBeenLastCalledWith(true);
    expect(report).toHaveBeenLastCalledWith(true);
  });

  it('comes back to its first row when the page asks', () => {
    const ref = createRef<GridHandle>();
    open(20, { ref });
    pressDown(SCREENFUL * 2);
    report.mockClear();

    act(() => ref.current?.toStart());

    expect(report).toHaveBeenCalledWith(false);
  });
});

describe('a grid under a wheel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('stops at the last row, header included', () => {
    const { wheel } = open(20, { header: tile('the header'), headerHeight: ROW });

    wheel(ROW * 500);
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(mounted().at(-1)).toBe('row 19');
    expect(mounted()).not.toContain('row 10');
  });

  it('shuts the pointer out until the wheel has rested', () => {
    const { viewport, wheel } = open(20);
    const clip = () => getComputedStyle(viewport.children[0] ?? viewport).pointerEvents;
    const resting = clip();

    wheel(ROW);
    expect(clip()).toBe('none');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(clip()).toBe(resting);
  });
});

describe('a grid whose props change', () => {
  it('keeps the focus where it is when the opening row changes', () => {
    const { update } = open(40, { initialIndex: 6 });

    update({ initialIndex: 20 });

    expect(ringed()).toEqual(['row 6']);
  });

  it('opens on the last row when it is asked for one past it', () => {
    open(10, { initialIndex: 500 });

    expect(ringed()).toEqual(['row 9']);
  });

  it('leaves out a header it was given no height for', () => {
    open(5, { header: tile('the header') });

    expect(mounted()).not.toContain('the header');
    expect(mounted()).toContain('row 0');
  });
});
