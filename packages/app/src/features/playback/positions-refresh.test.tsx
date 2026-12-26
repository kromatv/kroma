import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePositionsRefresh } from './positions-refresh.hook';

const LIST = ['kroma', 'http://kroma.test', 'playback', 'continueWatching'];

function app(client: { baseUrl: string } | null = { baseUrl: 'http://kroma.test' }) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(LIST, []);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => usePositionsRefresh(client), { wrapper });
  const isStale = () => queryClient.getQueryState(LIST)?.isInvalidated;
  return { refresh: () => act(() => result.current()), isStale };
}

function screenIs(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function away(ms: number) {
  screenIs('hidden');
  vi.setSystemTime(Date.now() + ms);
  screenIs('visible');
}

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
});

afterEach(() => {
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('the positions an app shows', () => {
  it('are read again when it comes back after a film on the television', () => {
    const { isStale } = app();

    away(3_600_000);

    expect(isStale()).toBe(true);
  });

  it('are kept when it was left for a moment', () => {
    const { isStale } = app();

    away(5_000);

    expect(isStale()).toBe(false);
  });

  it('are read again when a title is known to have moved', () => {
    const { refresh, isStale } = app();

    refresh();

    expect(isStale()).toBe(true);
  });

  it('are asked of nobody while no server is known', () => {
    const { refresh, isStale } = app(null);

    refresh();

    expect(isStale()).toBe(false);
  });
});
