import { ItemId } from '@kromatv/client/media';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogueClient } from '#mobile/lib/offline/catalogue.fixture';

const HEAT = ItemId.parse('heat');

const saved = (positionMs: number) => ({
  itemId: HEAT,
  positionMs,
  durationMs: null,
  updatedAt: '2026-12-25T12:00:00Z',
});

const signedIn = vi.hoisted(() => ({ client: {} }));
vi.mock('#mobile/lib/session', () => ({ useClient: () => signedIn.client }));

const { useLeftAt } = await import('./left-at.hook');

function phone(listed: unknown) {
  const { client, asked } = catalogueClient({ '/progress': listed });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  signedIn.client = client;
  const { progress, itemProgress } = client.query.playback;
  const keep = (key: readonly unknown[], data: unknown, at: number) =>
    queryClient.setQueryData(key, data, { updatedAt: at });
  return {
    asked,
    list: (positionMs: number, at: number) => keep(progress().queryKey, [saved(positionMs)], at),
    play: (positionMs: number, at: number) =>
      keep(itemProgress(HEAT).queryKey, saved(positionMs), at),
    show: () => renderHook(() => useLeftAt(HEAT)?.positionMs, { wrapper }).result,
  };
}

beforeEach(() => {
  onlineManager.setOnline(true);
});

describe('where the viewer left a title', () => {
  it('is what the server lists, asked once for the title of every row', async () => {
    const { show, asked } = phone([saved(300_000)]);

    const row = show();
    show();

    await waitFor(() => expect(row.current).toBe(300_000));
    expect(asked).toEqual(['/progress']);
  });

  it('is nowhere for a title the server does not list', async () => {
    const { show, asked } = phone([]);

    const row = show();

    await waitFor(() => expect(asked).toEqual(['/progress']));
    expect(row.current).toBeUndefined();
  });

  it.each([
    { what: 'what this phone played since the list was read', listedAt: 1, playedAt: 2, is: 60 },
    { what: 'the list read since this phone played', listedAt: 2, playedAt: 1, is: 30 },
  ])('is $what with the server out of reach', ({ listedAt, playedAt, is }) => {
    onlineManager.setOnline(false);
    const { list, play, show } = phone([]);
    list(30, listedAt);
    play(60, playedAt);

    expect(show().current).toBe(is);
  });
});
