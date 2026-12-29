import { layout, measuring } from '@kromatv/ui/testing';
import { act, render, renderHook, screen } from '@testing-library/react';
import { type ComponentProps, createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';
import type { PosterGridHandle } from './poster-grid.component';

vi.mock('@shopify/flash-list', async () => (await import('./flash-list.fixture')).flashListStub);
vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 40, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@kromatv/app', () => ({ posterWidth: () => 120 }));

const { PosterGrid } = await import('./poster-grid.component');
const { usePosterGridLayout } = await import('./poster-grid-layout.hook');
const { list, pullList, scrollList, sizeList } = await import('./flash-list.fixture');
const { posterHeight } = await import('./cards');
const { posterLabelHeight } = await import('#mobile/lib/poster-label');

const PHONE = { width: 390, height: 800 };
const CARD_W = 111;
const HEADER = 200;
const ROW = posterHeight(CARD_W) + posterLabelHeight(1);
const PITCH = ROW + 16;

const cards = Array.from({ length: 30 }, (_, index) => ({
  key: `m${index}`,
  title: `Title ${index}`,
  poster: null,
  route: `/item/m${index}`,
}));

function grid(props: Partial<ComponentProps<typeof PosterGrid>> = {}) {
  const ref = createRef<PosterGridHandle>();
  const { container } = render(
    <PosterGrid ref={ref} cards={cards} header={<h1>Films</h1>} {...props} />,
  );
  return { ref, container };
}

function sized(props: Partial<ComponentProps<typeof PosterGrid>> = {}) {
  const drawn = grid(props);
  sizeList(PHONE);
  layout(measuring(drawn.container), { height: HEADER });
  return drawn;
}

afterEach(() => {
  list.scrolledTo.length = 0;
});

describe('a grid of posters', () => {
  it('waits for its own width before it draws a poster', () => {
    grid({ cards, empty: <p>Nothing</p> });
    const before = screen.queryAllByText(/^Title/);

    sizeList(PHONE);

    expect(before).toHaveLength(0);
    expect(screen.queryByText('Nothing')).toBeNull();
    expect(screen.getAllByText(/^Title/)).toHaveLength(30);
  });

  it('keeps the posters off the edges and lets the header reach them', () => {
    const gutters = { left: 20, right: 60 };

    const { result } = renderHook(() => usePosterGridLayout({ count: 1, gutters }));

    expect(result.current.content).toEqual({ paddingStart: 14, paddingEnd: 54 });
    expect(result.current.bleed).toEqual({ marginStart: -14, marginEnd: -54 });
  });

  it('fills the row exactly between the gutters it is given', () => {
    const { container } = grid({ gutters: { left: 16, right: 56 } });

    sizeList(PHONE);

    expect(list.columns).toBe(3);
    expect(container.innerHTML).toContain('width: 98px');
  });

  it('says it is empty once it knows it is, not while it is being measured', () => {
    grid({ cards: [], empty: <p>Nothing</p> });
    const before = screen.queryByText('Nothing');

    sizeList(PHONE);

    expect(before).toBeNull();
    expect(screen.getByText('Nothing')).toBeTruthy();
  });

  it('draws its header at once and its footer after the posters', () => {
    grid({ footer: <footer>The end</footer> });

    expect(screen.getByRole('heading').textContent).toBe('Films');
    expect(screen.getByText('The end')).toBeTruthy();
  });

  it('goes without a header', () => {
    grid({ header: undefined });

    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('is refreshed by a pull', () => {
    const onRefresh = vi.fn();
    grid({ onRefresh });

    pullList();

    expect(onRefresh).toHaveBeenCalledOnce();
  });
});

describe('scrolling a grid to a poster', () => {
  it('puts its row just under the status bar', () => {
    const { ref } = sized();

    act(() => ref.current?.scrollToItem(7));

    expect(list.scrolledTo).toEqual([HEADER + 2 * PITCH - 40 - 8]);
  });

  it('never goes past the top', () => {
    const { ref } = grid({ header: undefined });
    sizeList(PHONE);

    act(() => ref.current?.scrollToItem(0));

    expect(list.scrolledTo).toEqual([0]);
  });
});

describe('what a grid says is on screen', () => {
  it('is the posters of the rows in view, each time they change', () => {
    const onVisibleItems = vi.fn();
    sized({ onVisibleItems });
    onVisibleItems.mockClear();

    scrollList(HEADER + PITCH, 2 * PITCH);
    scrollList(HEADER + PITCH + 1, 2 * PITCH);
    scrollList(HEADER + 4 * PITCH, 2 * PITCH);

    expect(onVisibleItems.mock.calls).toEqual([
      [{ first: 3, last: 8 }],
      [{ first: 3, last: 11 }],
      [{ first: 12, last: 17 }],
    ]);
  });

  it('is said again when the posters themselves change', () => {
    const onVisibleItems = vi.fn();
    const drawn = render(<PosterGrid cards={cards} onVisibleItems={onVisibleItems} />);
    sizeList(PHONE);
    onVisibleItems.mockClear();

    drawn.rerender(<PosterGrid cards={cards.slice(0, 2)} onVisibleItems={onVisibleItems} />);

    expect(onVisibleItems.mock.calls).toEqual([[{ first: 0, last: 1 }]]);
  });

  it('is nothing before the grid has a height', () => {
    const onVisibleItems = vi.fn();

    grid({ onVisibleItems });

    expect(onVisibleItems).not.toHaveBeenCalled();
  });

  it('is kept to itself when nobody asks', () => {
    sized();

    expect(() => scrollList(500, 400)).not.toThrow();
  });
});
