import { act, cleanup, render, screen } from '@testing-library/react';
import { createRef, useContext } from 'react';
import { Animated, Text, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { declared, layout } from '#ui/testing';

const EVERYWHERE = { GPU_MASKS: true, PAGE_MASKS: true };
const SMALL_ONLY = { GPU_MASKS: true, PAGE_MASKS: false };
const NOWHERE = { GPU_MASKS: false, PAGE_MASKS: false };

beforeEach(() => {
  vi.useFakeTimers();
  vi.doMock('react-native-svg', () => import('./native-mask.fixture'));
  vi.doMock('#ui/lib/mask/stable-masked-view.component', () => import('./native-mask.fixture'));
});

afterEach(() => {
  vi.doUnmock('#ui/lib/mask/gpu-masks');
  vi.doUnmock('#ui/lib/mask/stable-masked-view.component');
  vi.doUnmock('react-native-svg');
});

interface Page {
  masks: { GPU_MASKS: boolean; PAGE_MASKS: boolean };
  ground?: boolean;
  alone?: boolean;
}

const scrollerTop = () => ({ offset: new Animated.Value(0), content: createRef<View>() });

async function open({ masks, ground, alone }: Page) {
  vi.resetModules();
  vi.doMock('#ui/lib/mask/gpu-masks', () => masks);
  const { ScrollMask } = await import('./scroll-mask.component');
  const { ScrollPositionContext } = await import('../scroll/scroll-position');
  const { OnGround } = await import('./on-ground');
  const Behind = () => <Text>{useContext(OnGround) ? 'on the ground' : 'on a picture'}</Text>;
  const position = scrollerTop();
  const mask = (
    <ScrollMask inset={104} ground={ground} style={{ paddingTop: 6 }}>
      <Text>rails</Text>
      <Behind />
    </ScrollMask>
  );
  render(
    <ScrollPositionContext value={alone ? null : position}>
      <View ref={position.content}>{mask}</View>
    </ScrollPositionContext>,
  );
  return position;
}

const probe = () => screen.getByText('rails').previousElementSibling;

function placeAt(top: number) {
  Object.defineProperty(probe(), 'offsetTop', { configurable: true, value: top });
}

function measured(box: Element, { top, height }: { top: number; height: number }) {
  placeAt(top);
  layout(box, { height });
  runTimers();
}

function runTimers() {
  act(() => {
    vi.runAllTimers();
  });
}

const scrollTo = (offset: Animated.Value, y: number) => act(() => offset.setValue(y));

const moved = (id: string) =>
  screen.getByTestId(id).parentElement?.style.transform.replaceAll(/[^-\d]/g, '');

describe('<ScrollMask>', () => {
  it('masks its content where a page-sized mask is affordable', async () => {
    await open({ masks: EVERYWHERE, ground: true });

    expect(screen.getByTestId('masked').textContent).toContain('rails');
  });

  it('draws its content as it is where nothing masks, and outside of a scroller', async () => {
    await open({ masks: NOWHERE });
    await open({ masks: EVERYWHERE, alone: true });

    expect(screen.getAllByText('rails')).toHaveLength(2);
    expect(screen.queryByTestId('masked')).toBeNull();
  });

  it('still masks what does not sit on the ground colour where a page-sized mask is costly', async () => {
    await open({ masks: SMALL_ONLY });

    expect(screen.getByTestId('masked')).toBeTruthy();
  });

  it.each([EVERYWHERE, SMALL_ONLY, NOWHERE])(
    'tells the rows inside whether only the ground colour is behind them, with %o',
    async (masks) => {
      await open({ masks, ground: true });
      await open({ masks });

      expect(screen.getAllByText('on the ground')).toHaveLength(1);
      expect(screen.getAllByText('on a picture')).toHaveLength(1);
    },
  );

  it('shows the whole content until it is measured', async () => {
    await open({ masks: EVERYWHERE });

    expect(screen.queryByTestId('ramp')).toBeNull();
    expect(declared(screen.getByTestId('mask').children[0] ?? document.body, 'flex-grow')).toBe(
      '1',
    );
  });

  it('holds the mask still at the inset while the page scrolls under it', async () => {
    const { offset } = await open({ masks: EVERYWHERE });
    measured(screen.getByTestId('masked'), { top: 300, height: 500 });

    expect(moved('ramp')).toBe('-196');

    scrollTo(offset, 250);

    expect(moved('ramp')).toBe('54');
  });

  it('covers the content with the ground colour where a page-sized mask is costly', async () => {
    const { offset } = await open({ masks: SMALL_ONLY, ground: true });

    expect(screen.queryByTestId('masked')).toBeNull();
    expect(screen.queryByTestId('ramp')).toBeNull();

    measured(screen.getByText('rails').parentElement ?? document.body, { top: 300, height: 500 });
    scrollTo(offset, 320);

    expect(moved('ramp')).toBe('20');
  });

  it('measures again once the page has scrolled, for what grew above it', async () => {
    const { offset } = await open({ masks: EVERYWHERE });
    measured(screen.getByTestId('masked'), { top: 300, height: 500 });
    placeAt(340);

    scrollTo(offset, 10);
    scrollTo(offset, 20);
    runTimers();

    expect(moved('ramp')).toBe('-216');
  });

  it('keeps the whole height of the content opaque below the ramp', async () => {
    await open({ masks: EVERYWHERE });

    measured(screen.getByTestId('masked'), { top: 300, height: 500 });

    const below = screen.getByTestId('ramp').nextElementSibling ?? document.body;
    expect(declared(below, 'height')).toBe('696px');
  });

  it('stops following the page once it is gone, even with a measure on its way', async () => {
    const { offset } = await open({ masks: EVERYWHERE });
    runTimers();
    offset.setValue(10);

    cleanup();
    offset.setValue(20);

    expect(vi.getTimerCount()).toBe(0);
    expect(offset.hasListeners()).toBe(false);
  });
});
