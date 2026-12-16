// @vitest-environment jsdom

import { CardSection } from '@kromatv/client/media';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBrowseBands, viewerDay } from '#web/features/catalog/browse/use-browse-bands.hook';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

afterEach(() => {
  cleanup();
});

const movie = (id: string) => ({
  type: 'movie',
  item: {
    id,
    title: id,
    kind: 'movie',
    year: 2010,
    durationMs: 6_000_000,
    video: null,
    library: 'l1',
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
  },
});

const view = Array.from({ length: 120 }, (_, i) => ({ id: `t${i}` }));

function mount(sections: unknown[]) {
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () =>
      new Response(JSON.stringify(sections), { headers: { 'content-type': 'application/json' } }),
  );
  vi.stubGlobal('fetch', fetch);
  const runtime = createWebTestRuntime({});
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={runtime.queryClient}>
      <WebRuntimeProvider value={runtime}>{children}</WebRuntimeProvider>
    </QueryClientProvider>
  );
  const hook = renderHook(() => useBrowseBands('movies', view, 'release'), { wrapper });
  return { fetch, hook };
}

describe('useBrowseBands', () => {
  it('asks for the sections of its page, in its order, for the viewer’s day', async () => {
    const { fetch } = mount([]);

    await waitFor(() => expect(fetch).toHaveBeenCalled());

    const [input] = fetch.mock.calls[0] ?? [];
    const url = new URL(input instanceof Request ? input.url : (input ?? ''));
    expect(url.pathname).toBe('/api/home/bands');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      browse: 'movies',
      view: 'card',
      sort: 'release',
      day: String(viewerDay()),
    });
  });

  it('lays the sections it is sent across the grid', async () => {
    const title = CardSection.parse({
      id: 'spotlight:0',
      title: 'x',
      layout: 'spotlight',
      items: [movie('t90')],
    });
    const { hook } = mount([title]);

    await waitFor(() => expect(hook.result.current(6)).toHaveLength(1));

    expect(hook.result.current(6).map(({ key, row }) => [key, row])).toEqual([['spotlight:0', 2]]);
  });
});

describe('viewerDay', () => {
  it('turns at the viewer’s midnight rather than at the server’s', () => {
    vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-60);
    const lateInUtc = Date.UTC(2026, 10, 30, 23, 30);

    expect(viewerDay(lateInUtc)).toBe(Math.floor(Date.UTC(2026, 11, 1) / 86_400_000));
  });
});
