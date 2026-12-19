// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from './media-item.fixture';
import type { DownloadEntry } from './store';

const state = vi.hoisted(() => {
  const entries: DownloadEntry[] = [];
  const params: { clear?: string } = {};
  return {
    entries,
    params,
    remove: vi.fn(async () => undefined),
    watched: vi.fn(),
    setParams: vi.fn(),
  };
});

vi.mock('@kromatv/ui', () => ({ useFormat: () => ({ bytes: (size: number) => `${size} B` }) }));
vi.mock('expo-router', () => ({
  useLocalSearchParams: () => state.params,
  useRouter: () => ({ setParams: state.setParams }),
}));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: Record<string, unknown>) =>
    vars ? `${key} ${JSON.stringify(vars)}` : key,
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: { playback: { watched: () => ({ queryKey: ['watched'], queryFn: state.watched }) } },
  }),
}));
vi.mock('./downloads', () => ({
  useDownloads: () => ({ entries: state.entries, remove: state.remove }),
}));

const { useClearOnArrival, useClearWatched, useWatchedDownloads } =
  await import('./use-clear-watched.hook');

const entry = (itemId: string, sizeBytes: number): DownloadEntry => ({
  itemId,
  item: movie([]),
  fileUri: `file:///downloads/${itemId}.mp4`,
  posterUrl: null,
  backdropUrl: null,
  sizeBytes,
  downloadedAt: '2026-12-18T10:00:00Z',
});

function withQueries() {
  const queries = new QueryClient();
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
}

function asked(): AlertButton[] {
  return vi.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  state.entries = [];
  state.params = {};
});

describe('useWatchedDownloads', () => {
  it('lists the downloads of the titles the account has watched', async () => {
    state.entries = [entry('m1', 1), entry('m2', 2)];
    state.watched.mockResolvedValue(['m2']);

    const view = renderHook(() => useWatchedDownloads(), { wrapper: withQueries() });

    await waitFor(() => expect(view.result.current.map(({ itemId }) => itemId)).toEqual(['m2']));
  });

  it('lists nothing until the watched titles arrive', () => {
    state.entries = [entry('m1', 1)];
    state.watched.mockReturnValue(new Promise(() => undefined));

    const view = renderHook(() => useWatchedDownloads(), { wrapper: withQueries() });

    expect(view.result.current).toEqual([]);
  });
});

describe('useClearWatched', () => {
  it('asks first, with the count and the space it frees', () => {
    const view = renderHook(() => useClearWatched());

    view.result.current([entry('m1', 100), entry('m2', 50)]);

    expect(Alert.alert).toHaveBeenCalledWith(
      'offline.clearWatchedAsk {"count":2}',
      'offline.clearWatchedFrees {"size":"150 B"}',
      expect.any(Array),
    );
    expect(state.remove).not.toHaveBeenCalled();
  });

  it('deletes each download on a yes', async () => {
    const view = renderHook(() => useClearWatched());
    view.result.current([entry('m1', 100), entry('m2', 50)]);

    asked()
      .find(({ style }) => style === 'destructive')
      ?.onPress?.();

    await waitFor(() => expect(state.remove).toHaveBeenCalledTimes(2));
    expect(state.remove.mock.calls).toEqual([['m1'], ['m2']]);
  });
});

describe('useClearOnArrival', () => {
  it('offers the watched downloads once on a screen opened to clear them', () => {
    state.params = { clear: 'watched' };
    const clear = vi.fn();
    const found = [entry('m1', 1)];

    renderHook(() => useClearOnArrival(found, clear));

    expect(clear).toHaveBeenCalledWith(found);
    expect(state.setParams).toHaveBeenCalledWith({ clear: undefined });
  });

  it('offers nothing on a screen opened the usual way', () => {
    const clear = vi.fn();

    renderHook(() => useClearOnArrival([entry('m1', 1)], clear));

    expect(clear).not.toHaveBeenCalled();
    expect(state.setParams).not.toHaveBeenCalled();
  });
});
