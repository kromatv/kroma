import { layout } from '@kromatv/ui/testing';
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode, use } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus, Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LookContext } from '../skin/look.context';
import { Theatre } from './theatre.component';
import { usePointer } from './use-pointer.hook';

const chip = vi.hoisted(() => ({
  draw: vi.fn((_frameloop: string, _scene: ReactNode): void => undefined),
  close: vi.fn(),
}));

vi.mock('./gl-root', () => ({ openRoot: () => chip }));

vi.mock('expo-gl', async () => {
  const { useEffect } = await import('react');
  return {
    GLView: function View({ onContextCreate }: { onContextCreate: (gl: object) => void }) {
      useEffect(() => onContextCreate({}), [onContextCreate]);
      return null;
    },
  };
});

const heard: ((now: AppStateStatus) => void)[] = [];

function appIs(now: AppStateStatus): void {
  act(() => heard.forEach((hear) => hear(now)));
}

function open(scene: ReactNode = null, shown = 0) {
  const picture = <Text>A picture of it</Text>;
  const page = (settings: { paused: boolean }) => (
    <Theatre label="A Kromie" fallback={picture} shown={shown} {...settings}>
      {scene}
    </Theatre>
  );
  const { rerender, unmount } = render(page({ paused: false }));
  const box = screen.getByRole('img');
  layout(box, { width: 240, height: 240 });
  return { box, unmount, hold: () => rerender(page({ paused: true })) };
}

function Breaks(): ReactNode {
  throw new Error('no model');
}

/** A finger in the top right corner of the box. */
function touching(box: Element, moment: 'touchStart' | 'touchEnd'): Event {
  const finger = { identifier: 0, target: box, pageX: 240, pageY: 0 };
  const event = createEvent[moment](box, { touches: [finger], changedTouches: [finger] });
  return Object.assign(event, { locationX: 240, locationY: 0 });
}

function lastDrawn() {
  const [frameloop, scene] = chip.draw.mock.lastCall ?? [];
  return { frameloop, scene };
}

beforeEach(() => {
  heard.length = 0;
  chip.draw.mockReset();
  chip.close.mockReset();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  vi.spyOn(AppState, 'addEventListener').mockImplementation((_, hear) => {
    heard.push(hear);
    return { remove: () => undefined };
  });
});

describe('Theatre in an app', () => {
  it('is a picture with a name, that draws every frame', () => {
    const { box } = open();

    expect(box.getAttribute('aria-label')).toBe('A Kromie');
    expect(lastDrawn().frameloop).toBe('always');
  });

  it('draws nothing on a page behind another one', () => {
    const { hold } = open();

    hold();

    expect(lastDrawn().frameloop).toBe('never');
  });

  it('draws nothing while the app is in the background, and starts again after', () => {
    open();

    appIs('background');
    const away = lastDrawn().frameloop;
    appIs('active');

    expect([away, lastDrawn().frameloop]).toEqual(['never', 'always']);
  });

  it('draws only what changes for a reader who asked for less motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    open();

    await waitFor(() => expect(lastDrawn().frameloop).toBe('demand'));
  });

  it('plants fewer hairs, and looks at the finger until it is lifted', () => {
    const seen = vi.fn();
    function Watcher() {
      const { hairs } = use(LookContext);
      seen({ hairs, at: usePointer().current });
      return null;
    }
    const { box } = open(<Watcher />);
    const look = () => {
      render(<>{lastDrawn().scene}</>);
      return seen.mock.lastCall?.[0];
    };

    fireEvent(box, touching(box, 'touchStart'));
    const touched = look();
    fireEvent(box, touching(box, 'touchEnd'));

    expect(touched).toEqual({ hairs: 45_000, at: [0.5, 0.5] });
    expect(look()).toEqual({ hairs: 45_000, at: [0, 0] });
  });

  it('hands what goes wrong in the scene to the page', () => {
    vi.spyOn(console, 'error').mockReturnValue(undefined);

    open(<Breaks />);

    expect(() => render(<>{lastDrawn().scene}</>)).toThrow('no model');
  });

  it('closes the scene with the page', () => {
    const { unmount } = open();

    unmount();

    expect(chip.close).toHaveBeenCalledOnce();
  });
});
