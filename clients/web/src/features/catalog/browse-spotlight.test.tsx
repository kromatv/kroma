// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrowseSearch } from '#web/features/catalog/browse-search';
import type { HomeSection } from '#web/features/catalog/home/entries';

const api = vi.hoisted(() => ({ band: vi.fn() }));
vi.mock('#web/shared/lib/web-runtime', () => {
  const runtime = {
    queries: {
      userQueries: {
        band: (kind: string) => ({ queryKey: ['band', kind], queryFn: () => api.band(kind) }),
      },
    },
  };
  return { useWebRuntime: () => runtime };
});
vi.mock('#web/features/catalog/home/spotlight.component', () => ({
  Spotlight: ({ section }: { section: HomeSection }) => <section aria-label={section.title} />,
}));

const { BrowseSpotlight } = await import('#web/features/catalog/browse-spotlight.component');

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  cleanup();
  queryClient.clear();
});

function mount(search: BrowseSearch = {}) {
  render(
    <QueryClientProvider client={queryClient}>
      <BrowseSpotlight kind="shows" search={search} />
    </QueryClientProvider>,
  );
}

describe('the spotlight of a browse page', () => {
  it('draws the section the server picked for the page', async () => {
    api.band.mockResolvedValue({ title: "Don't miss", items: [{ type: 'show' }] });

    mount();

    expect(await screen.findByRole('region', { name: "Don't miss" })).not.toBeNull();
    expect(api.band).toHaveBeenCalledWith('shows');
  });

  it.each([{ genre: '28' }, { audio: 'fr' }, { subtitles: 'ja' }])(
    'draws nothing while %o narrows the page',
    async (search) => {
      api.band.mockResolvedValue({ title: "Don't miss", items: [{ type: 'show' }] });

      mount(search);
      await vi.waitFor(() => expect(api.band).toHaveBeenCalled());

      expect(screen.queryByRole('region')).toBeNull();
    },
  );

  it('draws nothing when the server picked nothing', async () => {
    api.band.mockResolvedValue(null);

    mount();
    await vi.waitFor(() => expect(api.band).toHaveBeenCalled());

    expect(screen.queryByRole('region')).toBeNull();
  });
});
