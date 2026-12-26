// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { EXIT_MS } from './constants';
import { useFilmPlayback } from './use-film-playback.hook';
import { useIntroExit } from './use-intro-exit.hook';
import { useIntroKeys } from './use-intro-keys.hook';

// A hook left mounted would take the next test's keys.
function press(key: string) {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  act(() => {
    document.body.dispatchEvent(e);
  });
  return e;
}

function pressCode(key: string | undefined, keyCode: number) {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'key', { value: key });
  Object.defineProperty(e, 'keyCode', { value: keyCode });
  act(() => {
    document.body.dispatchEvent(e);
  });
  return e;
}

it('replays nothing where there is no film on the page', () => {
  const { result } = renderHook(() => {
    const intro = useIntroExit(vi.fn());
    useFilmPlayback({ video: { current: null }, intro, loop: false, playable: true });
    return intro;
  });

  press('r');

  expect(result.current.exitedRef.current).toBe(true);
});

describe('useIntroExit', () => {
  beforeEach(() => vi.useFakeTimers());

  it('fades, then hands off exactly once after EXIT_MS', () => {
    const onDone = vi.fn();
    const { result } = renderHook(() => useIntroExit(onDone));

    expect(result.current.exiting).toBe(false);
    act(() => result.current.exit());
    expect(result.current.exiting).toBe(true);
    expect(onDone).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(EXIT_MS);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('is single-shot: a second exit (a late `ended` after a skip) is ignored', () => {
    const onDone = vi.fn();
    const { result } = renderHook(() => useIntroExit(onDone));

    act(() => result.current.exit());
    act(() => result.current.exit());
    act(() => {
      vi.advanceTimersByTime(EXIT_MS * 2);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('reopen() cancels a pending hand-off and re-arms the run (replay)', () => {
    const onDone = vi.fn();
    const { result } = renderHook(() => useIntroExit(onDone));

    act(() => result.current.exit());
    act(() => result.current.reopen());
    expect(result.current.exiting).toBe(false);
    expect(result.current.exitedRef.current).toBe(false);

    act(() => {
      vi.advanceTimersByTime(EXIT_MS * 2);
    });
    expect(onDone).not.toHaveBeenCalled();

    act(() => result.current.exit());
    act(() => {
      vi.advanceTimersByTime(EXIT_MS);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('clearTimers() drops the pending hand-off (unmount cleanup)', () => {
    const onDone = vi.fn();
    const { result } = renderHook(() => useIntroExit(onDone));

    act(() => result.current.exit());
    act(() => result.current.clearTimers());
    act(() => {
      vi.advanceTimersByTime(EXIT_MS * 2);
    });
    expect(onDone).not.toHaveBeenCalled();
  });
});

const keys = () => {
  const exit = vi.fn();
  const replay = vi.fn();
  const unblock = vi.fn();
  const view = renderHook(() => useIntroKeys({ exit, replay, unblock }));
  return { exit, replay, unblock, ...view };
};

const noop = () => undefined;

describe('useIntroKeys', () => {
  it.each(['Enter', ' ', 'Spacebar', 'Escape', 'GoBack', 'BrowserBack'])(
    'skips on %j without also unblocking',
    (key) => {
      const { exit, replay, unblock } = keys();
      const e = press(key);
      expect(exit).toHaveBeenCalledTimes(1);
      expect(replay).not.toHaveBeenCalled();
      expect(unblock).not.toHaveBeenCalled();
      expect(e.defaultPrevented).toBe(true);
    },
  );

  it.each([
    ['a Tizen remote Back', 'XF86Back', 10009],
    ['a Back from an engine without KeyboardEvent.key', undefined, 10009],
    ['an OK from an engine without KeyboardEvent.key', undefined, 13],
  ])('skips on %s', (_name, key, keyCode) => {
    const { exit } = keys();

    const e = pressCode(key, keyCode);

    expect(exit).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(true);
  });

  it('keeps a remote Back that skips from reaching the screen underneath', () => {
    keys();
    const screen = vi.fn();
    document.addEventListener('keydown', screen);
    onTestFinished(() => document.removeEventListener('keydown', screen));

    pressCode('XF86Back', 10009);

    expect(screen).not.toHaveBeenCalled();
  });

  it('replays on r / R', () => {
    const { exit, replay, unblock } = keys();
    press('r');
    press('R');
    expect(replay).toHaveBeenCalledTimes(2);
    expect(exit).not.toHaveBeenCalled();
    expect(unblock).not.toHaveBeenCalled();
  });

  it('routes any other key (arrows, letters) to unblock only', () => {
    const { exit, replay, unblock } = keys();
    press('ArrowRight');
    press('a');
    expect(unblock).toHaveBeenCalledTimes(2);
    expect(exit).not.toHaveBeenCalled();
    expect(replay).not.toHaveBeenCalled();
  });

  it('unblocks on a pointer gesture', () => {
    const { unblock } = keys();
    act(() => {
      document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(unblock).toHaveBeenCalledTimes(1);
  });

  it('calls the latest closures without re-registering', () => {
    const exit = vi.fn();
    const later = vi.fn();
    const { rerender } = renderHook(
      (p: { exit: () => void }) => useIntroKeys({ ...p, replay: noop, unblock: noop }),
      { initialProps: { exit } },
    );
    rerender({ exit: later });
    press('Enter');
    expect(exit).not.toHaveBeenCalled();
    expect(later).toHaveBeenCalledTimes(1);
  });

  it('stops listening once unmounted', () => {
    const { exit, unblock, unmount } = keys();
    unmount();
    press('Enter');
    press('ArrowUp');
    expect(exit).not.toHaveBeenCalled();
    expect(unblock).not.toHaveBeenCalled();
  });
});
