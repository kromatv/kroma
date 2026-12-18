// @vitest-environment jsdom

import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OfflineOwner } from './query-vault';

const disk = vi.hoisted(() => ({ files: new Map<string, string>() }));

vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: vi.fn(async () => undefined),
  readAsStringAsync: vi.fn(async (path: string) => {
    const held = disk.files.get(path);
    if (held === undefined) {
      throw new Error('missing');
    }
    return held;
  }),
  writeAsStringAsync: vi.fn(async (path: string, body: string) => {
    disk.files.set(path, body);
  }),
  moveAsync: vi.fn(async ({ from, to }: { from: string; to: string }) => {
    disk.files.set(to, disk.files.get(from) ?? '');
    disk.files.delete(from);
  }),
}));
vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
}));

const { useAccountQueries } = await import('./account-queries.hook');

const BASE = 'https://kroma.test';
const ANNA: OfflineOwner = { serverUrl: BASE, userId: 'anna' };
const BEN: OfflineOwner = { serverUrl: BASE, userId: 'ben' };
const ANNAS_FILE = 'file:///docs/kroma-offline/https_kroma_test-anna/queries.json';

afterEach(() => {
  disk.files.clear();
});

describe('one query cache per signed-in account', () => {
  it('is ready at once with nobody signed in', () => {
    const { result } = renderHook(() => useAccountQueries(null));

    expect(result.current.ready).toBe(true);
  });

  it('puts back what the phone kept for the account before it says it is ready', async () => {
    const key = ['kroma', BASE, 'media', 'movieCards'];
    disk.files.set(
      ANNAS_FILE,
      JSON.stringify({ v: 1, queries: [{ key, data: ['m1'], at: Date.now() }] }),
    );

    const { result } = renderHook(() => useAccountQueries(ANNA));
    const waited = result.current.ready;
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(waited).toBe(false);
    expect(result.current.queryClient.getQueryData(key)).toEqual(['m1']);
  });

  it('starts empty for an account the phone kept nothing for', async () => {
    const { result } = renderHook(() => useAccountQueries(ANNA));

    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.queryClient.getQueryCache().getAll()).toEqual([]);
  });

  it('drops everything on a switch to another account', async () => {
    const { result, rerender } = renderHook(({ owner }) => useAccountQueries(owner), {
      initialProps: { owner: ANNA },
    });
    await waitFor(() => expect(result.current.ready).toBe(true));
    const annas = result.current.queryClient;

    rerender({ owner: BEN });

    expect(result.current.queryClient).not.toBe(annas);
    expect(result.current.ready).toBe(false);
  });

  it('keeps the account a read it got once the kept reads are back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result, unmount } = renderHook(() => useAccountQueries(ANNA));
    await waitFor(() => expect(result.current.ready).toBe(true));

    result.current.queryClient.setQueryData(['kroma', BASE, 'playback', 'myList'], ['m1']);
    await vi.advanceTimersByTimeAsync(3000);
    unmount();
    vi.useRealTimers();

    const saved = JSON.parse(disk.files.get(ANNAS_FILE) ?? '{}');
    expect(saved.queries[0].data).toEqual(['m1']);
  });
});
