import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { FOCUS_BLEED } from '#ui/components/organisms/virtual/clip';
import { RING_ROOM } from '#ui/core/tokens';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared, layout, measuring, windowWidth } from '#ui/testing';
import { VirtualRail } from './virtual-rail.component';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
});

const DATA = Array.from({ length: 24 }, (_, i) => `Tile ${i}`);

const MORE = Array.from({ length: 24 }, (_, i) => `More ${i}`);

const rail = (data: readonly string[], itemWidth = 200) => (
  <VirtualRail
    data={data}
    itemWidth={itemWidth}
    style={{ height: 300 }}
    renderItem={(label) => <Text>{label}</Text>}
  />
);

function mount() {
  const { container } = render(rail(DATA));
  return container;
}

function element(node: Element | null | undefined): HTMLElement {
  if (!(node instanceof HTMLElement)) {
    throw new TypeError('expected an element');
  }
  return node;
}

const scrollerOf = (container: HTMLElement) =>
  element(container.firstElementChild?.firstElementChild);

const cellOf = (container: HTMLElement) =>
  element(scrollerOf(container).firstElementChild?.firstElementChild?.firstElementChild);

function flingTo(container: HTMLElement, scrollLeft: number): void {
  fireEvent.scroll(scrollerOf(container), { target: { scrollLeft } });
}

describe('a rail whose rows arrive after it does', () => {
  it('mounts the tiles it is handed, however far it reached while empty', () => {
    const { container, rerender } = render(rail([]));
    flingTo(container, 2_000);

    rerender(rail(DATA));

    expect(container.textContent).toContain('Tile 0');
  });
});

describe('a rail under a remote', () => {
  it('starts as wide as the row before it', () => {
    const { container, rerender } = render(<FocusScope>{rail(DATA)}</FocusScope>);
    layout(measuring(container), { width: 1000, height: 300 });

    rerender(
      <FocusScope>
        {rail(DATA)}
        {rail(MORE)}
      </FocusScope>,
    );

    expect(container.textContent).toContain('More 5');
    expect(container.textContent).not.toContain('More 8');
  });
});

describe('the first draw of a rail', () => {
  it('holds the tiles of a row as wide as the window, before anything is measured', () => {
    windowWidth(1000);

    const container = mount();

    expect(container.textContent).toContain('Tile 4');
    expect(container.textContent).not.toContain('Tile 9');
  });

  it('holds its first tiles while the page has no width to share between them', () => {
    windowWidth(0);

    const { container } = render(rail(DATA, -1));

    expect(container.textContent).toContain('Tile 0');
  });
});

describe('an unscoped rail', () => {
  it('renders a real scroller, not a translated row', () => {
    const container = mount();
    expect(container.querySelector('[style*="translate"]')).toBeNull();
  });

  it('leaves a vertical wheel to the browser', () => {
    const container = mount();
    const over = container.querySelector('div') as HTMLElement;
    const event = new WheelEvent('wheel', { deltaY: 300, cancelable: true, bubbles: true });
    over.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves a horizontal wheel to the browser too', () => {
    const container = mount();
    const over = container.querySelector('div') as HTMLElement;
    const event = new WheelEvent('wheel', { deltaX: 300, cancelable: true, bubbles: true });
    over.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('wears no mask at rest, so a frosted tile still has the page to sample', () => {
    expect(declared(scrollerOf(mount()), 'mask-image')).toBe('none');
  });

  it('masks the box that clips the row under a mouse, the ring of a lifted tile included', () => {
    const container = mount();

    fireEvent.pointerEnter(element(container.firstElementChild), { pointerType: 'mouse' });

    expect(declared(scrollerOf(container), 'mask-image')).toContain('linear-gradient');
  });
});

describe('a rail a pointer scrolls', () => {
  it('reaches past the row above and below, so a lifted tile keeps its ring and shadow', () => {
    const scroller = scrollerOf(mount());

    expect(declared(scroller, 'marginTop')).toBe(`-${FOCUS_BLEED}px`);
    expect(declared(scroller, 'paddingTop')).toBe(`${FOCUS_BLEED}px`);
    expect(declared(scroller, 'marginBottom')).toBe(`-${FOCUS_BLEED}px`);
    expect(declared(scroller, 'paddingBottom')).toBe(`${FOCUS_BLEED}px`);
  });

  it('lets the pointer through where it reaches past the row', () => {
    const scroller = scrollerOf(mount());
    const content = element(scroller.firstElementChild);

    expect(declared(scroller, 'pointerEvents')).toBe('none');
    expect(declared(content, 'pointerEvents')).toBe('auto');
  });

  it('keeps room for a ring before the first tile and after the last', () => {
    const gap = 10;
    const { container } = render(
      <VirtualRail
        data={DATA}
        itemWidth={200}
        gap={gap}
        style={{ height: 300 }}
        renderItem={(label) => <Text>{label}</Text>}
      />,
    );

    const row = element(scrollerOf(container).firstElementChild?.firstElementChild);

    expect(declared(row, 'paddingLeft')).toBe(`${RING_ROOM - gap / 2}px`);
    expect(declared(row, 'paddingRight')).toBe(`${RING_ROOM - gap / 2}px`);
  });

  it('reaches out by that room and the half-gap, so the first tile lines up with the row above', () => {
    const { container } = render(
      <VirtualRail
        data={DATA}
        itemWidth={200}
        gap={10}
        style={{ height: 300 }}
        renderItem={(label) => <Text>{label}</Text>}
      />,
    );

    const scroller = scrollerOf(container);

    expect(declared(scroller, 'marginLeft')).toBe(`-${RING_ROOM}px`);
    expect(declared(scroller, 'marginRight')).toBe(`-${RING_ROOM}px`);
  });
});

describe('a rail a D-pad moves', () => {
  it('masks its clip while there is more ahead', () => {
    const { container } = render(<FocusScope>{rail(DATA)}</FocusScope>);

    const strip = element(container.querySelector('[style*="translate"]'));

    expect(declared(element(strip.parentElement), 'mask-image')).toContain('linear-gradient');
  });

  it('reaches out by the half-gap, so the first tile lines up with the row above', () => {
    const { container } = render(
      <FocusScope>
        <VirtualRail
          data={DATA}
          itemWidth={200}
          gap={10}
          style={{ height: 300 }}
          renderItem={(label) => <Text>{label}</Text>}
        />
      </FocusScope>,
    );

    const strip = element(container.querySelector('[style*="translate"]'));

    expect(declared(strip, 'marginLeft')).toBe('-5px');
    expect(declared(strip, 'marginRight')).toBe('-5px');
  });
});

const arrows = (container: HTMLElement) =>
  [...container.querySelectorAll('[role="button"]')].map((arrow) =>
    declared(element(arrow), 'opacity'),
  );

describe('the paging arrows of a rail', () => {
  it('come up under a mouse', () => {
    const container = mount();

    fireEvent.pointerEnter(element(container.firstElementChild), { pointerType: 'mouse' });

    expect(arrows(container)).toEqual(['1', '1']);
  });

  it('stay down under a finger, so a tap on a tile reveals nothing', () => {
    const container = mount();

    fireEvent.pointerEnter(element(container.firstElementChild), { pointerType: 'touch' });

    expect(arrows(container)).toEqual(['0', '0']);
  });
});

describe('a rail a finger or a pointer pans', () => {
  it('comes to rest on the start of a tile', () => {
    const container = mount();

    expect(declared(scrollerOf(container), 'scrollSnapType')).toBe('x mandatory');
    expect(declared(cellOf(container), 'scrollSnapAlign')).toBe('start');
  });

  it('stops at each tile a swipe passes, where one tile is shown at a time', () => {
    const { container } = render(
      <VirtualRail
        data={DATA}
        itemWidth={200}
        oneByOne
        renderItem={(label) => <Text>{label}</Text>}
      />,
    );

    expect(declared(cellOf(container), 'scrollSnapStop')).toBe('always');
    expect(declared(cellOf(mount()), 'scrollSnapStop')).toBe('normal');
  });

  it('comes to rest with the room before the first tile still showing', () => {
    const gap = 10;
    const { container } = render(
      <VirtualRail
        data={DATA}
        itemWidth={200}
        gap={gap}
        style={{ height: 300 }}
        contentStyle={{ paddingHorizontal: 4 }}
        renderItem={(label) => <Text>{label}</Text>}
      />,
    );

    expect(declared(scrollerOf(container), 'scrollPaddingInlineStart')).toBe(
      `${4 + RING_ROOM - gap / 2}px`,
    );
  });
});
