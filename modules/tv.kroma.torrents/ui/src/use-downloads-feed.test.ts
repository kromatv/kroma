// @vitest-environment jsdom

import { moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadsView } from './schemas';
import { useDownloadsFeed } from './use-downloads-feed.hook';

const QUEUE: DownloadsView = {
  downloads: [],
  vpn: null,
  page: { page: 1, perPage: 10, total: 0, pageCount: 1 },
  stats: {
    downBps: 0,
    upBps: 0,
    peers: 0,
    active: 0,
    byStatus: {},
    totalDownloadedBytes: 0,
    totalUploadedBytes: 0,
    history: [],
  },
};

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function feed() {
  const host = moduleHost({ 'GET /downloads?page=1': QUEUE });
  const { result, rerender } = renderHook(({ page }) => useDownloadsFeed({ page }), {
    ...host,
    initialProps: { page: 1 },
  });
  await wait(0);
  return { host, result, rerender };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the queue as it moves', () => {
  it('is read again every ten seconds', async () => {
    const { host } = await feed();

    await wait(9_000);
    const before = host.requests.length;
    await wait(2_000);

    expect([before, host.requests.length]).toEqual([1, 2]);
  });

  it('is read again when it changes, once for the changes of a moment', async () => {
    const { host } = await feed();

    act(() => host.emit('download.completed'));
    await wait(1_499);
    act(() => host.emit('request.updated'));
    await wait(0);
    const together = host.requests.length;
    await wait(1);
    act(() => host.emit('vpn.status'));
    await wait(0);

    expect([together, host.requests.length]).toEqual([2, 3]);
  });

  it('keeps the latest frame of each download', async () => {
    const { host, result } = await feed();
    const frame = { downBps: 1, upBps: 2, peers: 3, peersSeen: 4, state: 'downloading' };

    act(() => host.emit('download.progress', { ...frame, id: 'd1', progress: 0.1 }));
    act(() => host.emit('download.progress', { ...frame, id: 'd2', progress: 0.5 }));
    act(() => host.emit('download.progress', { ...frame, id: 'd1', progress: 0.2 }));

    expect(result.current.live).toEqual({
      d1: { ...frame, progress: 0.2 },
      d2: { ...frame, progress: 0.5 },
    });
  });

  it('shows the last page while the next one is out of reach', async () => {
    const { result, rerender } = await feed();

    rerender({ page: 2 });
    await wait(0);

    expect(result.current.failed).toBe(true);
    expect(result.current.shown).toEqual(QUEUE);
  });
});
