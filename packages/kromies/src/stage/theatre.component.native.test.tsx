import { layout } from '@kromatv/ui/testing';
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode, use } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus, Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LookContext } from '../skin/look.context';
import { FADE } from './canvas';
import type { GiveUp, Sight } from './pace';
import { Theatre } from './theatre.component';
import { usePointer } from './use-pointer.hook';

const chip = vi.hoisted(() => ({
  begin: vi.fn(),
  set: vi.fn((_scene: ReactNode, _frameloop: string): void => undefined),
  open: vi.fn((): Promise<Sight> => Promise.resolve('open')),
  stop: vi.fn(),
  play: vi.fn((_giveUp: GiveUp) => chip.stop),
  close: vi.fn(),
}));

/** The view of a phone, which makes another context when it comes back to the screen. */
const view = vi.hoisted(() => ({ comesBack: (): void => undefined }));

vi.mock('./gl-root', () => ({
  openRoot: () => {
    chip.begin();
    return { ...chip };
  },
}));

vi.mock('expo-gl', async () => {
  const { useEffect, useState } = await import('react');
  return {
    GLView: function View({ onContextCreate }: { onContextCreate: (gl: object) => void }) {
      const [first] = useState(() => onContextCreate);
      useEffect(() => {
        view.comesBack = () => first({});
        first({});
      }, [first]);
      return null;
    },
  };
});

const heard: ((now: AppStateStatus) => void)[] = [];

function appIs(now: AppStateStatus): void {
  act(() => heard.forEach((hear) => hear(now)));
}

/** Long enough for the picture to go, if it does. */
function fadeTime(): Promise<void> {
  return act(() => new Promise<void>((done) => setTimeout(done, 2 * FADE)));
}

/** How much of something is seen, from 0 to 1. */
function seenAt(element: Element): number {
  const over = element.parentElement;
  return over ? Number(getComputedStyle(over).opacity || 1) : 1;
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
  return {
    box,
    unmount,
    hold: () => rerender(page({ paused: true })),
    picture: () => seenAt(screen.getByText('A picture of it')),
  };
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

  it('is decoration without a name', () => {
    const { container } = render(<Theatre shown={0}>{null}</Theatre>);

    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });

  it('opens once the scene is there, and draws every frame from then on', async () => {
    open(null, 1);

    await waitFor(() => expect(playing()).toBe(1));
    expect(chip.open).toHaveBeenCalledOnce();
  });

  it('is a picture, and draws nothing, before the scene is there', async () => {
    const { picture } = open(null, 0);
    await fadeTime();

    expect(chip.open).not.toHaveBeenCalled();
    expect(playing()).toBe(0);
    expect(picture()).toBe(1);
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

  it('draws nothing of it before its first frame is on the screen, for that reader too', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    chip.open.mockReturnValueOnce(new Promise(() => undefined));

    open();
    await fadeTime();

    expect(chip.set.mock.calls.map(([, frameloop]) => frameloop)).not.toContain('demand');
  });

  it('plants fewer hairs, and looks at the finger until it is lifted', async () => {
    const seen = vi.fn();
    function Watcher() {
      const { hairs } = use(LookContext);
      seen({ hairs, at: usePointer().current });
      return null;
    }
    const { box } = open(<Watcher />);
    await waitFor(() => expect(chip.set).toHaveBeenCalled());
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

  it('gives way to the picture once what it draws is on the screen', async () => {
    const { picture } = open();

    await waitFor(() => expect(playing()).toBe(1));

    await waitFor(() => expect(picture()).toBe(0));
  });

  it('stays a picture when something is wrong in the scene, though it opens later', async () => {
    const opening: ((sight: Sight) => void)[] = [];
    chip.open.mockReturnValueOnce(new Promise((done) => opening.push(done)));
    vi.spyOn(console, 'error').mockReturnValue(undefined);
    const { picture } = open(<Breaks />);
    await waitFor(() => expect(chip.open).toHaveBeenCalledOnce());

    render(<>{lastScene()}</>);
    opening.forEach((done) => done('open'));
    await fadeTime();

    expect(chip.close).toHaveBeenCalledOnce();
    expect(picture()).toBe(1);
  });

  it('is the picture again in a box of another size, until it is drawn there', async () => {
    const { box, picture } = open();
    await waitFor(() => expect(picture()).toBe(0));
    chip.open.mockReturnValueOnce(new Promise(() => undefined));

    layout(box, { width: 320, height: 320 });
    await waitFor(() => expect(chip.open).toHaveBeenCalledTimes(2));

    expect(picture()).toBe(1);
  });

  it('is the picture while the phone has the view back, and opens again in the next one', async () => {
    const { picture } = open();
    await waitFor(() => expect(picture()).toBe(0));

    act(() => chip.play.mock.lastCall?.[0]('gone'));
    await waitFor(() => expect(picture()).toBe(1));
    act(() => view.comesBack());

    await waitFor(() => expect(picture()).toBe(0));
    expect(chip.open).toHaveBeenCalledTimes(2);
    expect(chip.close).toHaveBeenCalledOnce();
    expect(playing()).toBe(1);
  });

  it('is the picture again before it begins in another view, which holds the app', async () => {
    const { picture } = open();
    await waitFor(() => expect(picture()).toBe(0));
    const seen = vi.fn();
    chip.begin.mockImplementationOnce(() => seen(picture()));

    act(() => view.comesBack());

    await waitFor(() => expect(seen).toHaveBeenCalledWith(1));
  });

  it('begins nothing in a view that is gone at once', async () => {
    const { unmount } = open();

    unmount();
    await fadeTime();

    expect(chip.begin).not.toHaveBeenCalled();
  });

  it('stays the picture when it cannot begin', async () => {
    vi.spyOn(console, 'error').mockReturnValue(undefined);
    chip.begin.mockImplementationOnce(() => {
      throw new Error('no context');
    });

    const { picture } = open();
    await fadeTime();

    expect(picture()).toBe(1);
    expect(chip.open).not.toHaveBeenCalled();
  });

  it('stays the picture when the view goes before its first frame', async () => {
    chip.open.mockResolvedValueOnce('gone');

    const { picture } = open();
    await fadeTime();

    expect(picture()).toBe(1);
    expect(playing()).toBe(0);
  });

  it('goes back to the picture when a frame cannot be drawn', async () => {
    const logged = vi.spyOn(console, 'error').mockReturnValue(undefined);
    const { picture } = open();
    await waitFor(() => expect(picture()).toBe(0));

    act(() => chip.play.mock.lastCall?.[0]('broken', new Error('no context')));

    await waitFor(() => expect(picture()).toBe(1));
    expect(chip.close).toHaveBeenCalledOnce();
    expect(logged.mock.calls.flat().map(String).join()).toContain('a frame could not be drawn');
  });

  it('goes back to the picture on a phone that is too slow', async () => {
    vi.spyOn(console, 'error').mockReturnValue(undefined);
    const { picture } = open();
    await waitFor(() => expect(picture()).toBe(0));

    act(() => chip.play.mock.lastCall?.[0]('slow'));

    await waitFor(() => expect(picture()).toBe(1));
    expect(chip.close).toHaveBeenCalledOnce();
  });

  it('closes the scene with the page', async () => {
    const { unmount } = open();
    await waitFor(() => expect(chip.set).toHaveBeenCalled());

    unmount();

    expect(chip.close).toHaveBeenCalledOnce();
  });
});
