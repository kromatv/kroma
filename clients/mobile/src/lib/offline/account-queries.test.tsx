import { mediaItem } from '@kromatv/client/test';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseTracks, chosenTracks } from '#mobile/lib/chosen-tracks';
import { UNSENT_PREFERENCES, unsentPreferences } from '#mobile/lib/unsent-preferences';
import type { OfflineOwner } from './account-folder';

vi.mock(
  '#mobile/lib/phone-folders',
  async () => (await import('#mobile/lib/phone-folders.fixture')).plainFolders,
);
vi.mock(
  'expo-file-system/legacy',
  async () => (await import('./fake-disk.fixture')).fakeFileSystem,
);
vi.mock('#mobile/lib/build-info', () => ({ buildInfo: { version: '0.1.41', commit: 'b2' } }));
const saving = vi.hoisted(() => vi.fn(() => ({ remove: () => undefined })));
vi.mock('react-native', () => ({ AppState: { addEventListener: saving } }));

const { useAccountQueries } = await import('./account-queries.hook');
const { disk, fakeFileSystem } = await import('./fake-disk.fixture');

const BASE = 'https://kroma.test';
const ANNA: OfflineOwner = { serverUrl: BASE, userId: 'anna' };
const BEN: OfflineOwner = { serverUrl: BASE, userId: 'ben' };
const ANNAS_LOG = 'file:///docs/kroma-offline/https_kroma_test-anna/queries.log';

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
    disk.files.set(ANNAS_LOG, `0.1.41 b2;\n${JSON.stringify(key)}\t${Date.now()}\t["m1"]`);

    const { result } = renderHook(() => useAccountQueries(ANNA));
    const waited = result.current.ready;
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(waited).toBe(false);
    expect(result.current.queryClient.getQueryData(key)).toEqual(['m1']);
  });

  it('reads what the phone kept once, and saves nothing before that', async () => {
    const { result } = renderHook(() => useAccountQueries(ANNA));
    const savedEarly = saving.mock.calls.length;
    await waitFor(() => expect(result.current.ready).toBe(true));
    const reads = fakeFileSystem.readAsStringAsync.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(savedEarly).toBe(0);
    expect(saving).toHaveBeenCalledTimes(1);
    expect(fakeFileSystem.readAsStringAsync).toHaveBeenCalledTimes(reads);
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

    expect(disk.files.get(ANNAS_LOG)).toMatch(/myList"\]\t\d+\t\["m1"\]$/);
  });

  it('keeps the tracks the viewer picked, and the languages the account was not sent', async () => {
    const { result, unmount } = renderHook(() => useAccountQueries(ANNA));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const { queryClient } = result.current;

    chooseTracks(queryClient, mediaItem('heat'), { subtitle: 'off' });
    queryClient.setQueryData(UNSENT_PREFERENCES, { audioLanguage: 'fr' });
    unmount();
    await waitFor(() => expect(disk.files.get(ANNAS_LOG)).toContain('audioLanguage'));
    const again = renderHook(() => useAccountQueries(ANNA));
    await waitFor(() => expect(again.result.current.ready).toBe(true));

    const kept = again.result.current.queryClient;
    expect(chosenTracks(kept, mediaItem('heat'))).toEqual({ subtitle: 'off' });
    expect(unsentPreferences(kept)).toEqual({ audioLanguage: 'fr' });
  });
});
