// @vitest-environment jsdom

import type { Trailer, TrailerList } from '@kromatv/client/trailers';
import { I18nProvider } from '@kromatv/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { useTrailer } from './use-trailer.hook';

const navigate = vi.hoisted(() => vi.fn());

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigate,
}));

const SUBTITLED: Trailer = {
  video: 'Way9Dexny3w',
  name: 'Official Trailer',
  language: 'en',
  version: 'subtitled',
  kind: 'trailer',
  official: true,
  publishedAt: null,
};

let cache: QueryClient;
let runtime: ReturnType<typeof createWebTestRuntime>;

function listed(list: TrailerList) {
  const fetched = vi.fn(async () => Response.json(list));
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <WebRuntimeProvider value={runtime}>
      <QueryClientProvider client={cache}>
        <I18nProvider locale="en">{children}</I18nProvider>
      </QueryClientProvider>
    </WebRuntimeProvider>
  );
}

const trailer = (tmdbId: number | null) =>
  renderHook(() => useTrailer('movie', tmdbId, 'Dune'), { wrapper });

beforeEach(() => {
  cache = new QueryClient();
  runtime = createWebTestRuntime({}, () => cache);
  navigate.mockReset();
});

describe('the trailer of a title', () => {
  it('is named by how it reaches the viewer and opens the trailer page', async () => {
    listed({ playable: true, trailers: [SUBTITLED] });

    const { result } = trailer(693134);

    await waitFor(() => expect(result.current?.label).toBe('Trailer (subtitled)'));
    result.current?.open();
    expect(navigate).toHaveBeenCalledWith({
      to: '/trailer/$kind/$tmdbId',
      params: { kind: 'movie', tmdbId: '693134' },
      search: { title: 'Dune' },
    });
  });

  it('is not offered while the server cannot play it', async () => {
    const fetched = listed({ playable: false, trailers: [SUBTITLED] });

    const { result } = trailer(693134);

    await waitFor(() => expect(fetched).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });

  it('is not asked for a title with no TMDB id', () => {
    const fetched = listed({ playable: true, trailers: [SUBTITLED] });

    const { result } = trailer(null);

    expect(result.current).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });
});
