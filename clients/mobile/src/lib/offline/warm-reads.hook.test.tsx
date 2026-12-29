import type { MediaItem } from '@kromatv/client/media';
import { mediaItem } from '@kromatv/client/test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import { catalogueClient, episode } from './catalogue.fixture';

const phone = vi.hoisted(() => {
  const entries: { item: MediaItem }[] = [];
  return { reachable: true, ready: true, entries, foreground: (_state: string): void => undefined };
});
const warmReads = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const warmArt = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const onceQuiet = vi.hoisted(() => vi.fn(() => Promise.resolve()));

vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (_type: string, listener: (state: string) => void) => {
      phone.foreground = listener;
      return { remove: () => undefined };
    },
  },
}));
vi.mock('#mobile/lib/home-layouts.hook', () => ({ useHomeLayouts: () => ['hero', 'stage'] }));
vi.mock('#mobile/lib/downloads', () => ({ useDownloads: () => ({ entries: phone.entries }) }));
vi.mock('./offline', () => ({
  useServerReachable: () => phone.reachable,
  useKeptReadsReady: () => phone.ready,
}));
vi.mock('./warm-reads', () => ({ warmReads }));
vi.mock('./warm-art', () => ({ warmArt }));
vi.mock('#mobile/lib/quiet', () => ({ onceQuiet }));
vi.mock('./phone-art', () => ({ artVault: 'vault', phoneArt: 'phone' }));

const { useWarmReads } = await import('./warm-reads.hook');

const { client } = catalogueClient();
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

beforeEach(() => {
  phone.reachable = true;
  phone.ready = true;
  phone.entries = [];
});

describe('useWarmReads', () => {
  it('warms the reads, around the shows downloaded, once the server answers and the kept ones are back', async () => {
    phone.entries = [{ item: episode('s4', 1, 1) }, { item: mediaItem('heat') }];

    renderHook(() => useWarmReads(client), { wrapper });

    await waitFor(() => expect(warmReads).toHaveBeenCalledTimes(1));
    expect(warmReads).toHaveBeenCalledWith(
      expect.objectContaining({ downloadedShows: ['s4'], layouts: ['hero', 'stage'] }),
    );
  });

  it('warms the grids posters once the reads are in', async () => {
    renderHook(() => useWarmReads(client), { wrapper });

    await waitFor(() =>
      expect(warmArt).toHaveBeenCalledWith(expect.objectContaining({ vault: 'vault' }), 'phone'),
    );
  });

  it('waits while the server is out of reach', () => {
    phone.reachable = false;

    renderHook(() => useWarmReads(client), { wrapper });

    expect(onceQuiet).not.toHaveBeenCalled();
  });

  it('waits with no one signed in', () => {
    renderHook(() => useWarmReads(null), { wrapper });

    expect(onceQuiet).not.toHaveBeenCalled();
  });

  it('leaves the page being opened go first', async () => {
    const page = deferred();
    onceQuiet.mockReturnValueOnce(page.promise);
    renderHook(() => useWarmReads(client), { wrapper });
    await act(() => Promise.resolve());
    const before = warmReads.mock.calls.length;

    page.resolve();

    await waitFor(() => expect(warmReads).toHaveBeenCalledTimes(1));
    expect(before).toBe(0);
  });

  it('reads nothing for an app that left the screen meanwhile', async () => {
    const page = deferred();
    onceQuiet.mockReturnValueOnce(page.promise);
    renderHook(() => useWarmReads(client), { wrapper });

    act(() => phone.foreground('background'));
    await act(async () => page.resolve());

    expect(warmReads).not.toHaveBeenCalled();
  });

  it('warms again each time the app comes back to the screen', async () => {
    renderHook(() => useWarmReads(client), { wrapper });
    await waitFor(() => expect(warmReads).toHaveBeenCalledTimes(1));

    act(() => phone.foreground('background'));
    act(() => phone.foreground('active'));

    await waitFor(() => expect(warmReads).toHaveBeenCalledTimes(2));
  });
});
