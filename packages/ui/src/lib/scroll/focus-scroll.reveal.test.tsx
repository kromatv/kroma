import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { RING_ROOM } from '#ui/core/tokens';
import { type FrostLayer, FrostLayerContext } from '#ui/lib/gl-frost/context';
import { type NodeBox, reportSizes, sizedBy } from '#ui/testing-sizes';
import { FocusColumn, FocusRegion, FocusScope } from '../focus/focus-scope.component';
import { FocusRail, FocusScroll, type FocusScrollProps } from './focus-scroll.component';
import { ScrollEdge } from './scroll-edge.component';

const STEP = 100;
const COUNT = 10;
const VIEWPORT = 450;

const geometry = new WeakMap<Element, NodeBox>();

beforeAll(() => sizedBy((node) => geometry.get(node)));

const glide = vi.fn<FrostLayer['glide']>();

const FROST: FrostLayer = { register: () => () => {}, glide };

beforeEach(() => {
  glide.mockReset().mockReturnValue(true);
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

async function settle() {
  await wait(0);
  await wait(0);
}

async function press(key: string, times = 1) {
  for (let at = 0; at < times; at += 1) {
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });
  }
  await settle();
}

const items = Array.from({ length: COUNT }, (_, at) => (
  <Focusable key={at} label={`Item ${at}`} autoFocus={at === 0} />
));

interface PageProps extends Omit<FocusScrollProps, 'children'> {
  edge?: ReactNode;
}

function Page({ edge, ...props }: Readonly<PageProps>) {
  return (
    <FocusScope>
      <FocusScroll {...props}>
        <Box testID="items">
          <FocusColumn>{items}</FocusColumn>
        </Box>
        {edge}
      </FocusScroll>
    </FocusScope>
  );
}

function Rail(props: Readonly<Omit<FocusScrollProps, 'children'>>) {
  return (
    <FocusScope>
      <FocusRail {...props}>
        <Box testID="items">
          <FocusRegion>{items}</FocusRegion>
        </Box>
      </FocusRail>
    </FocusScope>
  );
}

function scrolling() {
  const content = screen.getByTestId('items').parentElement;
  const scroller = content?.parentElement;
  if (!content || !scroller) {
    throw new Error('nothing scrolls these items');
  }
  return { content, scroller };
}

const boxAt = (offset: number, length: number): NodeBox => ({
  top: offset,
  height: length,
  left: offset,
  width: length,
});

async function laidOut(length = STEP * COUNT) {
  const { content, scroller } = scrolling();
  geometry.set(scroller, boxAt(0, VIEWPORT));
  geometry.set(content, boxAt(0, length));
  for (let at = 0; at < COUNT; at += 1) {
    geometry.set(screen.getByLabelText(`Item ${at}`), boxAt(at * STEP, STEP));
  }
  const scroll = vi.fn();
  Object.assign(scroller, { scroll });
  reportSizes();
  await settle();
  scroll.mockClear();
  return { scroll, content, scroller };
}

const FRAME = 20;

async function scrolledTo(scroller: HTMLElement, top: number) {
  scroller.scrollTop = top;
  fireEvent.scroll(scroller);
  await wait(FRAME);
}

describe('a page scrolled by the focus', () => {
  it('rests every row at the same height below its top edge', async () => {
    render(<Page offsetFromStart={40} />);
    const { scroll } = await laidOut();

    await press('ArrowDown', 3);

    expect(scroll).toHaveBeenLastCalledWith({ top: 3 * STEP - 40, left: 0, behavior: 'smooth' });
  });

  it('jumps to the row where motion is reduced, frost or not', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    render(
      <FrostLayerContext value={FROST}>
        <Page />
      </FrostLayerContext>,
    );
    const { scroll } = await laidOut();
    glide.mockClear();

    await press('ArrowDown', 3);

    expect(scroll).toHaveBeenLastCalledWith({ top: 3 * STEP, left: 0, behavior: 'auto' });
    expect(glide).not.toHaveBeenCalled();
  });

  it('shows its start whole for a first row that begins under the padding of the content', async () => {
    render(<Page contentStyle={{ paddingVertical: STEP }} />);
    const { scroll } = await laidOut();

    await press('ArrowDown', 1);

    expect(scroll).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'smooth' });
  });

  it('moves a list only as far as showing the row whole takes', async () => {
    render(<Page reveal="nearest" />);
    const { scroll } = await laidOut();

    await press('ArrowDown', 3);
    const inSight = scroll.mock.calls.length;
    await press('ArrowDown');

    expect(inSight).toBe(0);
    expect(scroll).toHaveBeenLastCalledWith({
      top: 5 * STEP + RING_ROOM - VIEWPORT,
      left: 0,
      behavior: 'smooth',
    });
  });

  it('shows the focused row again once the content is long enough to', async () => {
    render(<Page />);
    const { scroll, content } = await laidOut(VIEWPORT + 50);
    await press('ArrowDown', 4);
    const short = scroll.mock.lastCall?.[0].top;

    geometry.set(content, boxAt(0, STEP * COUNT));
    reportSizes();
    await settle();

    expect(short).toBe(50);
    expect(scroll.mock.lastCall?.[0].top).toBe(4 * STEP);
  });

  it('stays where the pointer put it when the content grows', async () => {
    render(<Page />);
    const { scroll } = await laidOut();
    act(() => {
      globalThis.dispatchEvent(new MouseEvent('mousemove'));
    });

    reportSizes();
    await settle();

    expect(scroll).not.toHaveBeenCalled();
  });

  it('draws what comes next as a hand nears the end, and not as the focus does', async () => {
    const onNear = vi.fn();
    render(<Page edge={<ScrollEdge onNear={onNear} />} />);
    const { content, scroller } = await laidOut();
    geometry.set(content.lastElementChild ?? content, boxAt(STEP * 8, 0));

    await press('ArrowDown', 3);
    await scrolledTo(scroller, 3 * STEP);
    const byFocus = onNear.mock.calls.length;
    await scrolledTo(scroller, 3 * STEP + 20);

    expect(byFocus).toBe(0);
    expect(onNear).toHaveBeenCalledOnce();
  });

  it('says when it leaves its start and when it is back', async () => {
    const onScrolledChange = vi.fn();
    render(<Page onScrolledChange={onScrolledChange} />);
    const { scroller } = await laidOut();

    await scrolledTo(scroller, 1);
    await scrolledTo(scroller, 2);
    await scrolledTo(scroller, 300);
    await scrolledTo(scroller, 0);

    expect(onScrolledChange.mock.calls).toEqual([[true], [false]]);
  });

  it('lets the frost glide it, and scrolls itself where the frost cannot', async () => {
    render(
      <FrostLayerContext value={FROST}>
        <Page />
      </FrostLayerContext>,
    );
    const { scroll } = await laidOut();

    await press('ArrowDown', 2);
    const whileGliding = scroll.mock.calls.length;
    glide.mockReturnValue(false);
    await press('ArrowDown');

    expect(glide.mock.calls.map(([, horizontal, offset]) => [horizontal, offset])).toContainEqual([
      false,
      2 * STEP,
    ]);
    expect(whileGliding).toBe(0);
    expect(scroll.mock.lastCall?.[0].top).toBe(3 * STEP);
  });
});

describe('a rail scrolled by the focus', () => {
  it('rests a tile past the room its ring takes', async () => {
    render(<Rail />);
    const { scroll } = await laidOut();

    await press('ArrowRight', 3);

    expect(scroll).toHaveBeenLastCalledWith({
      top: 0,
      left: 3 * STEP - RING_ROOM,
      behavior: 'smooth',
    });
  });

  it('moves only as far as the tile takes under `nearest`', async () => {
    render(<Rail reveal="nearest" offsetFromStart={10} />);
    const { scroll } = await laidOut();

    await press('ArrowRight', 4);

    expect(scroll.mock.lastCall?.[0].left).toBe(5 * STEP + RING_ROOM + 10 - VIEWPORT);
  });
});
