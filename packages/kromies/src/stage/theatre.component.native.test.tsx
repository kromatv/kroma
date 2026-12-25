import { layout } from '@kromatv/ui/testing';
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode, use } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus, Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LookContext } from '../skin/look.context';
import { Boundary } from './boundary';
import { Theatre } from './theatre.component';
import { usePointer } from './use-pointer.hook';

const chip = vi.hoisted(() => ({
  set: vi.fn((_scene: ReactNode, _frameloop: string): void => undefined),
  open: vi.fn(() => Promise.resolve()),
  stop: vi.fn(),
  play: vi.fn((_giveUp: (why: Error) => void) => chip.stop),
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

function open(scene: ReactNode = null, shown = 1) {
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

/** The scene as the page last put it there. */
function lastScene(): ReactNode {
  return chip.set.mock.lastCall?.[0];
}

/** How many of the plays that began are still going on. */
function playing(): number {
  return chip.play.mock.calls.length - chip.stop.mock.calls.length;
}

beforeEach(() => {
  heard.length = 0;
  Object.values(chip).forEach((part) => part.mockClear());
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  vi.spyOn(AppState, 'addEventListener').mockImplementation((_, hear) => {
    heard.push(hear);
    return { remove: () => undefined };
  });
});

describe('Theatre in an app', () => {
  it('is a picture with a name', () => {
    const { box } = open();

    expect(box.getAttribute('aria-label')).toBe('A Kromie');
  });

  it('opens once the scene is there, and draws every frame from then on', async () => {
    open(null, 1);

    await waitFor(() => expect(playing()).toBe(1));
    expect(chip.open).toHaveBeenCalledOnce();
  });

  it('draws nothing before the scene is there', async () => {
    open(null, 0);
    await act(() => Promise.resolve());

    expect(chip.open).not.toHaveBeenCalled();
    expect(playing()).toBe(0);
  });

  it('draws nothing on a page behind another one', async () => {
    const { hold } = open();
    await waitFor(() => expect(playing()).toBe(1));

    hold();

    expect(playing()).toBe(0);
  });

  it('draws nothing while the app is in the background, and goes on after', async () => {
    open();
    await waitFor(() => expect(playing()).toBe(1));

    appIs('background');
    const away = playing();
    appIs('active');

    expect([away, playing()]).toEqual([0, 1]);
    expect(chip.open).toHaveBeenCalledOnce();
  });

  it('draws only what changes for a reader who asked for less motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    open();

    await waitFor(() => expect(chip.set.mock.lastCall?.[1]).toBe('demand'));
    expect(playing()).toBe(0);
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
      render(<>{lastScene()}</>);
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

    expect(() => render(<>{lastScene()}</>)).toThrow('no model');
  });

  it('hands a phone that is too slow to the page', async () => {
    const failed = vi.fn();
    vi.spyOn(console, 'error').mockReturnValue(undefined);
    render(
      <Boundary fallback={null} onError={failed}>
        <Theatre label="A Kromie" shown={1}>
          {null}
        </Theatre>
      </Boundary>,
    );
    layout(screen.getByRole('img'), { width: 240, height: 240 });
    await waitFor(() => expect(playing()).toBe(1));
    const slow = new Error('too slow');

    act(() => chip.play.mock.lastCall?.[0](slow));

    expect(failed).toHaveBeenCalledWith(slow);
  });

  it('closes the scene with the page', () => {
    const { unmount } = open();

    unmount();

    expect(chip.close).toHaveBeenCalledOnce();
  });
});
