import { mediaItem } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { catalogueClient } from '#mobile/lib/offline/catalogue.fixture';

const FILE = {
  chapters: [
    { startMs: 0, endMs: 60_000, title: 'Opening' },
    { startMs: 60_000, endMs: 120_000, title: 'Arrakis' },
  ],
};
const { client, asked } = catalogueClient({ '/items/heat/chapters': FILE });
vi.mock('#mobile/lib/session', () => ({ useClient: () => client }));

const { usePlayerChapters } = await import('./use-player-chapters.hook');

const HEAT = mediaItem('heat', { markers: null });

const queries = new QueryClient();

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <QueryClientProvider client={queries}>
      <I18nProvider locale="en">{children}</I18nProvider>
    </QueryClientProvider>
  );
}

describe('the chapters of the scrub bar', () => {
  it('asks nothing for a download played offline', () => {
    const { result } = renderHook(() => usePlayerChapters(HEAT, { durSec: 120, online: false }), {
      wrapper,
    });

    expect(result.current).toEqual([]);
    expect(asked).toEqual([]);
  });

  it('are the ones the file has', async () => {
    const { result } = renderHook(() => usePlayerChapters(HEAT, { durSec: 120, online: true }), {
      wrapper,
    });

    await waitFor(() =>
      expect(result.current.map(({ title }) => title)).toEqual(['Opening', 'Arrakis']),
    );
  });
});
