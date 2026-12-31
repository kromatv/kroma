// @vitest-environment jsdom
import { fakeVideo } from '@kromatv/core/test';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#web/features/playback/controller/use-video-playback.fixture';

const itemProgress = vi.fn();
const save = vi.fn((_id: string, _positionMs: number, _durationMs: number) =>
  Promise.resolve({ watched: false }),
);
const saveOnLeaving = vi.fn((...place: Parameters<typeof save>) => save(...place));
const setWatched = vi.fn();
const noteWatched = vi.fn();
interface StubAuth {
  client: {
    playback: {
      itemProgress: typeof itemProgress;
      save: typeof save;
      saveOnLeaving: typeof saveOnLeaving;
    };
  };
  user: { id: string } | null;
}
const auth: StubAuth = { client: { playback: { itemProgress, save, saveOnLeaving } }, user: null };

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => auth }));
vi.mock('#web/shared/lib/providers/watched', () => ({
  useWatched: () => ({ setWatched, noteWatched }),
}));

const { useResumeProgress } = await import('#web/features/playback/use-resume-progress.hook');

const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));

function render() {
  const item = movie();
  const videoRef = { current: null };
  const getPosition = atPosition(0);
  return renderHook(() => useResumeProgress({ videoRef, mounted: 'one', item, getPosition }));
}

const atPosition = (sec: number) => () => sec;

function watch(sec: number, over: Parameters<typeof movie>[0] = {}, duration = Number.NaN) {
  const item = movie(over);
  const video = fakeVideo({ duration });
  const videoRef = { current: video.el };
  const getPosition = atPosition(sec);
  const view = renderHook(
    ({ mounted }) => useResumeProgress({ videoRef, mounted, item, getPosition }),
    { initialProps: { mounted: 'one' } },
  );
  const replace = () => {
    const other = fakeVideo({ duration });
    videoRef.current = other.el;
    view.rerender({ mounted: 'two' });
    return other;
  };
  return { ...view, video, replace };
}

beforeEach(() => {
  auth.user = { id: 'u1' };
  itemProgress.mockResolvedValue(null);
});
afterEach(() => {
  itemProgress.mockReset();
  save.mockReset();
  save.mockResolvedValue({ watched: false });
  saveOnLeaving.mockClear();
  setWatched.mockReset();
  noteWatched.mockReset();
});

describe('useResumeProgress across a session refresh', () => {
  it('offers the resume once when the refresh hands the same account back', async () => {
    auth.user = { id: 'u1' };
    itemProgress.mockResolvedValue({ positionMs: 40_000, durationMs: 100_000 });
    const view = render();
    await settle();
    itemProgress.mockResolvedValue({ positionMs: 52_000, durationMs: 100_000 });

    auth.user = { id: 'u1' };
    view.rerender();
    await settle();

    expect(itemProgress).toHaveBeenCalledTimes(1);
    expect(view.result.current).toBe(40);
  });

  it('asks again for another account', async () => {
    auth.user = { id: 'u1' };
    itemProgress.mockResolvedValue({ positionMs: 40_000, durationMs: 100_000 });
    const view = render();
    await settle();
    itemProgress.mockResolvedValue({ positionMs: 52_000, durationMs: 100_000 });

    auth.user = { id: 'u2' };
    view.rerender();
    await settle();

    expect(itemProgress).toHaveBeenCalledTimes(2);
    expect(view.result.current).toBe(52);
  });
});

describe('useResumeProgress opening a title', () => {
  it('has nowhere to resume from in a title never watched, or when the server is out of reach', async () => {
    const fresh = render();
    await settle();
    itemProgress.mockRejectedValue(new Error('offline'));
    const offline = render();
    await settle();

    expect(fresh.result.current).toBeNull();
    expect(offline.result.current).toBeNull();
  });

  it('ignores an answer that comes after the player closed', async () => {
    itemProgress.mockResolvedValue({ positionMs: 40_000, durationMs: 100_000 });
    const view = render();

    view.unmount();
    await settle();

    expect(view.result.current).toBeNull();
  });

  it('asks and saves nothing while nobody is signed in', async () => {
    auth.user = null;
    const { video, unmount } = watch(30);

    video.fire('pause');
    unmount();
    await settle();

    expect(itemProgress).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });
});

describe('useResumeProgress saving', () => {
  it('saves the absolute position every ten seconds', () => {
    vi.useFakeTimers();
    watch(42);

    vi.advanceTimersByTime(20_000);

    expect(save.mock.calls).toEqual([
      ['m1', 42_000, 100_000],
      ['m1', 42_000, 100_000],
    ]);
  });

  it('saves on a pause and when the player closes', () => {
    const { video, unmount } = watch(42);

    video.fire('pause');
    unmount();
    video.fire('pause');

    expect(save).toHaveBeenCalledTimes(2);
  });

  it('saves when the page goes, by a request that outlives it', () => {
    const { unmount } = watch(42);

    window.dispatchEvent(new Event('pagehide'));
    unmount();
    window.dispatchEvent(new Event('pagehide'));

    expect(saveOnLeaving.mock.calls).toEqual([['m1', 42_000, 100_000]]);
  });

  it('listens to the element that takes the place of the first one', () => {
    const { video, replace } = watch(42);

    const other = replace();
    expect(save).not.toHaveBeenCalled();
    video.fire('pause');
    other.fire('pause');
    other.fire('ended');

    expect(save).toHaveBeenCalledOnce();
    expect(setWatched).toHaveBeenCalledOnce();
  });

  it('does not keep the first five seconds of a title', () => {
    watch(4.9).video.fire('pause');
    expect(save).not.toHaveBeenCalled();

    watch(5).video.fire('pause');
    expect(save).toHaveBeenCalledOnce();
  });

  it('takes the length from the element for a title the library has none for', () => {
    watch(42, { durationMs: undefined }, 90).video.fire('pause');

    expect(save).toHaveBeenCalledWith('m1', 42_000, 90_000);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 0])(
    'saves nothing against a length of %s',
    (duration) => {
      watch(42, { durationMs: undefined }, duration).video.fire('pause');

      expect(save).not.toHaveBeenCalled();
    },
  );

  it('notes the title as watched when the server says so', async () => {
    save.mockResolvedValue({ watched: true });
    watch(95).video.fire('pause');
    await settle();

    expect(noteWatched).toHaveBeenCalledWith('m1');
  });

  it('notes nothing while the title is not watched, or when the save is lost', async () => {
    watch(42).video.fire('pause');
    save.mockRejectedValue(new Error('offline'));
    watch(42).video.fire('pause');
    await settle();

    expect(noteWatched).not.toHaveBeenCalled();
  });

  it('marks the title as watched at its natural end', () => {
    watch(100).video.fire('ended');

    expect(setWatched).toHaveBeenCalledWith('m1', true);
  });

  it('saves nothing without an element', () => {
    render().unmount();

    expect(save).not.toHaveBeenCalled();
  });
});
