// @vitest-environment jsdom

import { onlineManager, QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HealthRoute } from './phone-reach';

const phone = vi.hoisted(() => ({
  network: (_connected: { isConnected: boolean }): void => undefined,
  foreground: (_state: string): void => undefined,
}));

vi.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ isConnected: true }),
  addNetworkStateListener: (listener: (state: { isConnected: boolean }) => void) => {
    phone.network = listener;
    return { remove: () => undefined };
  },
}));
vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_type: string, listener: (state: string) => void) => {
      phone.foreground = listener;
      return { remove: () => undefined };
    },
  },
}));

const { OfflineProvider, useKeptReadsReady, useRecheckServer, useServerReachable } =
  await import('./offline');

function serverThat(health: () => Promise<unknown>): HealthRoute {
  return { media: { health } };
}

function mounted(client: HealthRoute | null, queryClient = new QueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <OfflineProvider client={client} queryClient={queryClient} ready={false}>
      {children}
    </OfflineProvider>
  );
  const view = renderHook(
    () => ({
      ready: useKeptReadsReady(),
      reachable: useServerReachable(),
      recheck: useRecheckServer(),
    }),
    { wrapper },
  );
  return { ...view, queryClient };
}

beforeEach(() => {
  vi.useFakeTimers();
  onlineManager.setOnline(true);
});

afterEach(() => {
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

describe('watching the signed-in server', () => {
  it('tells the screens whether the kept reads are back', () => {
    const { result, unmount } = mounted(null);

    expect(result.current.ready).toBe(false);
    unmount();
  });

  it('says the server is out of reach once a read failed and the server stays silent', async () => {
    const health = vi.fn(() => Promise.reject(new TypeError('Network request failed')));
    const { result, queryClient, unmount } = mounted(serverThat(health));

    await act(async () => {
      await queryClient
        .query({
          queryKey: ['kroma', 'x', 'media', 'item', 'a'],
          queryFn: () => Promise.reject(new TypeError('Network request failed')),
          retry: false,
        })
        .catch(() => undefined);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(health).toHaveBeenCalledOnce();
    expect(result.current.reachable).toBe(false);
    unmount();
  });

  it('asks the server again when a person asks for it', async () => {
    const health = vi.fn(() => Promise.resolve({}));
    const { result, unmount } = mounted(serverThat(health));

    await act(async () => {
      result.current.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(health).toHaveBeenCalledOnce();
    expect(result.current.reachable).toBe(true);
    unmount();
  });

  it('goes back online for whoever comes next when the account leaves', async () => {
    const health = vi.fn(() => Promise.reject(new TypeError('Network request failed')));
    const { result, unmount } = mounted(serverThat(health));
    await act(async () => {
      phone.network({ isConnected: false });
      await vi.advanceTimersByTimeAsync(0);
    });
    const whileAway = result.current.reachable;

    unmount();

    expect(whileAway).toBe(false);
    expect(onlineManager.isOnline()).toBe(true);
  });
});
