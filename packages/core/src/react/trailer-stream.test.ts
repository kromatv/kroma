// @vitest-environment jsdom
import { fakeClient } from '@kromatv/client/test';
import type { Trailer, TrailerPreparation } from '@kromatv/client/trailers';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTrailerStream } from './trailer-stream.hook';

const answers = (...statuses: TrailerPreparation['status'][]) => {
  const queue = [...statuses];
  return vi.fn(async () => ({ status: queue.shift() ?? 'ready' }));
};

const TRAILER: Trailer = {
  video: 'v1',
  name: 'Official Trailer',
  language: 'en',
  version: 'subtitled',
  kind: 'trailer',
  official: true,
  publishedAt: null,
};

function follow(prepare: () => Promise<TrailerPreparation>) {
  const client = fakeClient({
    trailers: {
      prepare,
      streamUrl: (kind: string, tmdbId: number, video: string) => `${kind}/${tmdbId}/${video}`,
    },
  });
  return renderHook(
    (trailer: Trailer) => useTrailerStream(client, { kind: 'movie', tmdbId: 7, trailer }),
    { initialProps: TRAILER },
  );
}

beforeEach(() => vi.useFakeTimers());

describe('following a trailer until it plays', () => {
  it('asks again every second while the server prepares it', async () => {
    const prepare = answers('preparing', 'preparing', 'ready');
    const { result } = follow(prepare);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(result.current).toEqual({ state: 'ready', src: 'movie/7/v1' });
    expect(prepare).toHaveBeenCalledTimes(3);
  });

  it('stops asking once the server says it failed', async () => {
    const prepare = answers('preparing', 'failed');
    const { result } = follow(prepare);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(result.current).toEqual({ state: 'failed', src: null });
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it('reads a request that never answered as failed', async () => {
    const prepare = vi.fn(async (): Promise<TrailerPreparation> => {
      throw new Error('offline');
    });
    const { result } = follow(prepare);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });

    expect(result.current).toEqual({ state: 'failed', src: null });
  });

  it('starts over on another trailer', async () => {
    const { result, rerender } = follow(answers('ready', 'preparing', 'ready'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });

    rerender({ ...TRAILER, video: 'v2' });
    const started = result.current;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

    expect(started).toEqual({ state: 'preparing', src: null });
    expect(result.current).toEqual({ state: 'ready', src: 'movie/7/v2' });
  });

  it('drops the answer that comes once the player is gone', async () => {
    const prepare = answers('preparing');
    const { unmount } = follow(prepare);

    unmount();
    await vi.advanceTimersByTimeAsync(5000);

    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it('stops asking once the player is gone', async () => {
    const prepare = answers('preparing', 'preparing', 'preparing');
    const { unmount } = follow(prepare);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });

    unmount();
    await vi.advanceTimersByTimeAsync(5000);

    expect(prepare).toHaveBeenCalledTimes(1);
  });
});
