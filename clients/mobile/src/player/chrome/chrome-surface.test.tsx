import { layout, windowWidth } from '@kromatv/ui/testing';
import { act, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { touch } from '#mobile/player/gestures.fixture';
import type { ChromeFrame } from './chrome-surface.component';

const haptics = vi.hoisted(() => ({ impactAsync: vi.fn(async () => undefined) }));

vi.mock('expo-haptics', () => ({ ...haptics, ImpactFeedbackStyle: { Light: 'light' } }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 10, right: 20, bottom: 30, left: 40 }),
}));

const { ChromeSurface } = await import('./chrome-surface.component');

const HIDDEN_AFTER_MS = 4000;
const NOTE_MS = 1100;

beforeEach(() => {
  vi.useFakeTimers();
});

const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

function surface(props: Partial<ComponentProps<typeof ChromeSurface>> = {}) {
  const frames: ChromeFrame[] = [];
  const skip = vi.fn();
  const onZoom = vi.fn();
  const { container } = render(
    <ChromeSurface
      engine={{ waiting: false, skip }}
      fill={false}
      onZoom={onZoom}
      compact={false}
      {...props}
    >
      {(frame) => {
        frames.push(frame);
        return null;
      }}
    </ChromeSurface>,
  );
  const measured = [...container.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  const measure = (width: number, height: number) =>
    layout(measured ?? container, { width, height });
  const frame = () => {
    const last = frames.at(-1);
    if (!last) {
      throw new Error('nothing drawn');
    }
    return last;
  };
  return { frame, measure, skip, onZoom, drawn: () => frames.length };
}

describe('where the controls stand', () => {
  it('clears them from above and below while they are up', () => {
    const { frame } = surface();

    act(() => frame().onBarLayout(100));

    expect(frame()).toMatchObject({ visible: true, top: 74, lift: 110, insets: { left: 40 } });
  });

  it('comes back to the edges once they go', () => {
    const { frame } = surface();

    pass(HIDDEN_AFTER_MS);

    expect(frame()).toMatchObject({ visible: false, top: 22, lift: 50 });
  });

  it('knows no notch in the picture of an upright phone', () => {
    const { frame } = surface({ compact: true });

    expect(frame()).toMatchObject({
      visible: true,
      top: 42,
      lift: 16,
      insets: { top: 0, right: 0, bottom: 0, left: 0 },
    });
  });

  it('keeps them up while the film waits for the network', () => {
    const { frame } = surface({ engine: { waiting: true, skip: vi.fn() } });

    pass(HIDDEN_AFTER_MS);

    expect(frame().visible).toBe(true);
  });

  it('gives the size of the picture, and of the window until it is measured', () => {
    windowWidth(390);
    const { frame, measure } = surface();
    const unmeasured = frame().width;

    measure(600, 300);

    expect(unmeasured).toBe(390);
    expect(frame()).toMatchObject({ width: 600, height: 300 });
  });

  it('follows a picture that only grows taller', () => {
    const { frame, measure } = surface();
    measure(600, 300);

    measure(600, 400);

    expect(frame()).toMatchObject({ width: 600, height: 400 });
  });

  it('draws nothing again for a picture that keeps its size', () => {
    const { measure, drawn } = surface();
    measure(600, 300);
    measure(600, 300);
    const before = drawn();

    measure(600, 300);

    expect(drawn()).toBe(before);
  });
});

describe('a tap on the picture', () => {
  it('hides the controls, then shows them', () => {
    const { frame } = surface();

    touch('tap', 'onDeactivate');
    const hidden = frame().visible;
    touch('tap', 'onDeactivate');

    expect(hidden).toBe(false);
    expect(frame().visible).toBe(true);
  });
});

describe('a double tap on the picture', () => {
  it.each([
    ['left', 199, -10],
    ['right', 401, 10],
  ])('skips ten seconds on its %s third and shows the controls', (_third, x, seconds) => {
    const { frame, measure, skip } = surface();
    measure(600, 300);
    pass(HIDDEN_AFTER_MS);

    touch('doubleTap', 'onDeactivate', { x });

    expect(skip).toHaveBeenCalledExactlyOnceWith(seconds);
    expect(haptics.impactAsync).toHaveBeenCalledExactlyOnceWith('light');
    expect(frame().visible).toBe(true);
  });

  it.each([
    ['in the middle', { x: 200 }],
    ['in the middle, near the right', { x: 400 }],
    ['called off', { x: 10, canceled: true }],
  ])('does nothing %s', (_where, at) => {
    const { measure, skip } = surface();
    measure(600, 300);

    touch('doubleTap', 'onDeactivate', at);

    expect(skip).not.toHaveBeenCalled();
    expect(haptics.impactAsync).not.toHaveBeenCalled();
  });
});

describe('a pinch on the picture', () => {
  it.each([
    { what: 'fills the screen', fill: false, scale: 1.2, note: 'player.zoomFill' },
    { what: 'shows the whole picture', fill: true, scale: 0.8, note: 'player.zoomFit' },
  ])('$what, and says so for a moment', ({ fill, scale, note }) => {
    const { onZoom } = surface({ fill, notice: 'preparing' });

    touch('pinch', 'onDeactivate', { scale });
    const said = screen.queryByText(note);
    pass(NOTE_MS);

    expect(onZoom).toHaveBeenCalledExactlyOnceWith(!fill);
    expect(haptics.impactAsync).toHaveBeenCalledOnce();
    expect(said).not.toBeNull();
    expect(screen.queryByText(note)).toBeNull();
    expect(screen.getByText('preparing')).toBeTruthy();
  });

  it.each([
    ['too small to mean it, open', false, 1.14],
    ['too small to mean it, closed', true, 0.86],
    ['open on a picture that fills', true, 1.5],
    ['closed on a whole picture', false, 0.5],
  ])('changes nothing: %s', (_why, fill, scale) => {
    const { onZoom } = surface({ fill });

    touch('pinch', 'onDeactivate', { scale });

    expect(onZoom).not.toHaveBeenCalled();
    expect(haptics.impactAsync).not.toHaveBeenCalled();
  });
});
