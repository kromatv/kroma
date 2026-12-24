// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type PersistPort,
  useResumeAndPersist,
} from '#tv/features/playback/player/use-resume-and-persist.hook';
import { movie } from '#tv/shared/playback/engine.fixture';

const FILM = movie('film');
const SAVE_EVERY_MS = 10_000;

const save = vi.fn<KromaClient['playback']['save']>(async () => ({ watched: false }));
const markWatched = vi.fn(async (_id: string) => undefined);

function person({ signedIn = true } = {}) {
  return Object.assign(fakeClient({ playback: { save, markWatched } }), { hasAuth: signedIn });
}

const at = (sec: number, port: Partial<PersistPort> = {}): PersistPort => ({
  getPosition: () => sec,
  getDuration: () => 3600,
  paused: false,
  endedNonce: 0,
  ...port,
});

function watch(port: PersistPort, client = person()) {
  return renderHook(({ now }) => useResumeAndPersist(client, FILM, now), {
    initialProps: { now: port },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  save.mockClear();
  markWatched.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('where a person is in a film', () => {
  it('is saved every ten seconds, from where the playhead is by then', () => {
    const { rerender } = watch(at(20));
    rerender({ now: at(30) });

    vi.advanceTimersByTime(SAVE_EVERY_MS);

    expect(save.mock.calls).toEqual([['film', 30_000, 3_600_000]]);
  });

  it('is saved when they pause, and when they leave', () => {
    const { rerender, unmount } = watch(at(20));
    rerender({ now: at(40, { paused: true }) });

    unmount();

    expect(save.mock.calls.map(([, positionMs]) => positionMs)).toEqual([40_000, 40_000]);
  });

  it('is saved from the fifth second on', () => {
    const { rerender } = watch(at(4.9));
    vi.advanceTimersByTime(SAVE_EVERY_MS);
    expect(save).not.toHaveBeenCalled();

    rerender({ now: at(5) });
    vi.advanceTimersByTime(SAVE_EVERY_MS);

    expect(save).toHaveBeenCalledOnce();
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'is not saved while the film is %d seconds long',
    (sec) => {
      const { unmount } = watch(at(20, { getDuration: () => sec, paused: true }));

      vi.advanceTimersByTime(SAVE_EVERY_MS);
      unmount();

      expect(save).not.toHaveBeenCalled();
    },
  );

  it('goes on being saved after the server refused one', async () => {
    save.mockRejectedValueOnce(new Error('down'));
    watch(at(20));

    await vi.advanceTimersByTimeAsync(2 * SAVE_EVERY_MS);

    expect(save).toHaveBeenCalledTimes(2);
  });

  it('is watched once the film ran out, each time it does', () => {
    const { rerender } = watch(at(3600));
    expect(markWatched).not.toHaveBeenCalled();

    rerender({ now: at(3600, { endedNonce: 1 }) });
    rerender({ now: at(3600, { endedNonce: 2 }) });

    expect(markWatched.mock.calls).toEqual([['film'], ['film']]);
  });

  it('ends without an error when the server is away', async () => {
    const lost = vi.fn();
    process.on('unhandledRejection', lost);
    const away = Object.assign(
      fakeClient({ playback: { save, markWatched: () => Promise.reject(new Error('down')) } }),
      { hasAuth: true },
    );
    const { rerender } = watch(at(3600), away);

    rerender({ now: at(3600, { endedNonce: 1 }) });
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off('unhandledRejection', lost);

    expect(lost).not.toHaveBeenCalled();
  });

  it('stays unsaid while nobody is signed in', () => {
    const guest = person({ signedIn: false });
    const { rerender, unmount } = watch(at(20), guest);
    rerender({ now: at(20, { paused: true, endedNonce: 1 }) });

    vi.advanceTimersByTime(SAVE_EVERY_MS);
    unmount();

    expect(save).not.toHaveBeenCalled();
    expect(markWatched).not.toHaveBeenCalled();
  });
});
