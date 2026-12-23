// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { OVERSCAN } from '#ui/components/organisms/virtual/clip';
import { DirectionContext } from '#ui/lib/language/direction';
import { contentRoot, declared, layout, onScreen, wearsRing } from '#ui/testing';
import { VirtualRail, type VirtualRailProps } from './virtual-rail.component';

afterEach(cleanup);

const DATA = Array.from({ length: 24 }, (_, at) => `Tile ${at}`);
const PITCH = 200;
const VIEWPORT = 1000;

type Given = Partial<VirtualRailProps<string>>;

function rail(props: Given = {}) {
  return (
    <VirtualRail
      data={DATA}
      itemWidth={PITCH}
      style={{ height: 300 }}
      renderItem={(label, at) => <Focusable label={label} autoFocus={at === 0} />}
      {...props}
    />
  );
}

function under(remote: 'pad' | 'pointer', props: Given = {}, width = VIEWPORT) {
  const wrap = (given: Given) =>
    remote === 'pad' ? onScreen(rail(given), { remote: true }) : rail(given);
  const view = render(wrap(props));
  layout(contentRoot(view.container), { width });
  return { ...view, redraw: (next: Given) => view.rerender(wrap(next)) };
}

function parentOf(el: HTMLElement): HTMLElement {
  const parent = el.parentElement;
  if (!parent) {
    throw new Error('the element stands alone');
  }
  return parent;
}

const tiles = () => screen.getAllByRole('button').filter((el) => el.ariaLabel?.startsWith('Tile'));

const ringed = () => tiles().find((el) => wearsRing(el))?.ariaLabel;

const cellOf = (label: string) => parentOf(screen.getByLabelText(label));

function strip(container: HTMLElement): string | null {
  const moved = container.querySelector<HTMLElement>('[style*="translate"]');
  return moved?.style.transform ?? null;
}

function press(key: string, times = 1) {
  for (let done = 0; done < times; done += 1) {
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });
  }
}

function scrollerOf(container: HTMLElement): Element {
  const scroller = contentRoot(container).firstElementChild;
  if (!scroller) {
    throw new Error('the row has no scroller');
  }
  return scroller;
}

const arrow = (name: RegExp) => screen.getByRole('button', { name, hidden: true });

const fade = (name: RegExp) => declared(parentOf(arrow(name)), 'opacity');

describe('a rail a D-pad walks', () => {
  it('stands still until the ring comes within a tile of its edge, then moves a tile a press', () => {
    const { container } = under('pad');

    press('ArrowRight', 3);
    const still = strip(container);
    press('ArrowRight', 2);

    expect(ringed()).toBe('Tile 5');
    expect(still).toContain('translateX(0px)');
    expect(strip(container)).toContain(`translateX(-${PITCH * 2}px)`);
  });

  it('keeps as many tiles ahead of the ring as it is asked to', () => {
    const { container } = under('pad', { edgeMargin: 0 });

    press('ArrowRight', 5);

    expect(strip(container)).toContain(`translateX(-${PITCH}px)`);
  });

  it('fits whole tiles into its width', () => {
    under('pad', {}, 900);

    expect(declared(cellOf('Tile 0'), 'width')).toBe('180px');
  });

  it('tells which tile the ring is on, once per tile', () => {
    const onIndexChange = vi.fn();
    under('pad', { onIndexChange });

    press('ArrowRight', 2);
    press('ArrowLeft');

    expect(onIndexChange.mock.calls).toEqual([[1], [2], [1]]);
  });

  it('asks for more as the ring nears the last tile', () => {
    const onEndReached = vi.fn();
    under('pad', { data: DATA.slice(0, 6), onEndReached });

    press('ArrowRight', 2);
    const early = onEndReached.mock.calls.length;
    press('ArrowRight');

    expect(early).toBe(0);
    expect(onEndReached).toHaveBeenCalledTimes(1);
  });

  it('stays where it is under a wandering pointer', () => {
    const onIndexChange = vi.fn();
    const { container } = under('pad', { onIndexChange });
    const before = strip(container);

    fireEvent.mouseMove(window);
    fireEvent.mouseEnter(screen.getByLabelText('Tile 6'));

    expect(onIndexChange).toHaveBeenCalledWith(6);
    expect(strip(container)).toBe(before);
  });

  it('comes back onto its tiles when their width changes', () => {
    const { container, redraw } = under('pad');
    press('ArrowRight', 6);
    const before = strip(container);

    redraw({ itemWidth: 250 });

    expect(before).toContain('translateX(-600px)');
    expect(strip(container)).toContain('translateX(-500px)');
  });

  it('fades the ends that have more behind them', () => {
    under('pad');
    const opened = [fade(/previous/i), fade(/next/i)];

    press('ArrowRight', 6);

    expect(opened).toEqual(['0', '1']);
    expect([fade(/previous/i), fade(/next/i)]).toEqual(['1', '1']);
  });

  it('brings the tile it is asked for to its start', () => {
    const onIndexChange = vi.fn();
    const { container, redraw } = under('pad', { index: 0, onIndexChange });

    redraw({ index: 4, onIndexChange });

    expect(strip(container)).toContain(`translateX(-${PITCH * 4}px)`);
    expect(onIndexChange).not.toHaveBeenCalled();
  });

  it('goes a screenful less a tile when its arrow is pressed', () => {
    const onIndexChange = vi.fn();
    const { container } = under('pad', { onIndexChange });

    fireEvent.click(arrow(/next/i));
    const next = strip(container);
    fireEvent.click(arrow(/previous/i));

    expect(next).toContain(`translateX(-${VIEWPORT - PITCH}px)`);
    expect(strip(container)).toContain('translateX(0px)');
    expect(onIndexChange.mock.calls).toEqual([[4], [0]]);
  });

  it('walks towards the end of the line where the line runs right to left', () => {
    const { container } = render(
      onScreen(<DirectionContext value="rtl">{rail()}</DirectionContext>, { remote: true }),
    );
    layout(contentRoot(container), { width: VIEWPORT });

    press('ArrowLeft', 5);

    expect(ringed()).toBe('Tile 5');
    expect(strip(container)).toContain(`translateX(${PITCH * 2}px)`);
  });
});

describe('a rail a pointer scrolls through', () => {
  it('mounts what it shows and a little ahead, and more as it goes', () => {
    const { container } = under('pointer');
    const opened = tiles().length;

    fireEvent.scroll(scrollerOf(container), { target: { scrollLeft: 1200 } });

    expect(opened).toBe(VIEWPORT / PITCH + OVERSCAN + 1);
    expect(tiles()).toHaveLength((1200 + VIEWPORT) / PITCH + OVERSCAN + 1);
  });

  it('tells the first tile in view', () => {
    const onIndexChange = vi.fn();
    const { container } = under('pointer', { onIndexChange });

    fireEvent.scroll(scrollerOf(container), { target: { scrollLeft: 610 } });

    expect(onIndexChange.mock.calls).toEqual([[3]]);
  });

  it.each([
    [100, 0],
    [0, 1],
  ])('%i px short of two tiles from its end, asks for more %i times', (short, asked) => {
    const onEndReached = vi.fn();
    const { container } = under('pointer', { onEndReached });
    const end = DATA.length * PITCH - VIEWPORT;

    fireEvent.scroll(scrollerOf(container), {
      target: { scrollLeft: end - PITCH * 2 - short },
    });

    expect(onEndReached).toHaveBeenCalledTimes(asked);
  });

  it('scrolls a screenful less a tile when its arrow is pressed', () => {
    const { container } = under('pointer');
    const scrolled = scrollerOf(container);

    fireEvent.click(arrow(/next/i));

    expect(scrolled.scrollLeft).toBe(VIEWPORT - PITCH);
  });

  it('leaves the row where it is when a tab moves the focus onto a tile', () => {
    const onIndexChange = vi.fn();
    const { container } = under('pointer', { onIndexChange });

    fireEvent.focus(screen.getByLabelText('Tile 6'));

    expect(scrollerOf(container).scrollLeft).toBe(0);
    expect(onIndexChange).not.toHaveBeenCalled();
  });

  it('fades only the ends that have more behind them, and only under a mouse', () => {
    const { container } = under('pointer');
    const away = [fade(/previous/i), fade(/next/i)];

    fireEvent.pointerEnter(contentRoot(container), { pointerType: 'mouse' });

    expect(away).toEqual(['0', '0']);
    expect([fade(/previous/i), fade(/next/i)]).toEqual(['0', '1']);
  });

  it('has no arrows at all when it is asked for none', () => {
    under('pointer', { arrows: false });

    expect(screen.queryByRole('button', { name: /next/i, hidden: true })).toBeNull();
  });

  it('leaves a gap in its data empty rather than drawing it', () => {
    const { container } = under('pointer', { data: Array.from({ length: 3 }) });

    expect(tiles()).toHaveLength(0);
    expect(scrollerOf(container)).toBeInstanceOf(HTMLElement);
  });
});
