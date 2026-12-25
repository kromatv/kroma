import { ItemId } from '@kromatv/client/media';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogueClient } from '#mobile/lib/offline/catalogue.fixture';

const HEAT = ItemId.parse('heat');

const signedIn = vi.hoisted(() => ({ client: {} }));
vi.mock('#mobile/lib/session', () => ({ useClient: () => signedIn.client }));
vi.mock('./progress', () => ({
  useProgressQueue: () => ({ held: () => Promise.resolve(null) }),
}));

const { useOpeningPosition } = await import('./opening-position.hook');

function phone() {
  const { client } = catalogueClient();
  const queryClient = new QueryClient();
  const { queryKey } = client.query.playback.itemProgress(HEAT);
  signedIn.client = client;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return {
    leave: (positionMs: number) =>
      queryClient.setQueryData(queryKey, {
        itemId: HEAT,
        positionMs,
        durationMs: null,
        updatedAt: '2026-12-25T12:00:00Z',
      }),
    open: () => renderHook(() => useOpeningPosition(HEAT), { wrapper }),
  };
}

beforeEach(() => {
  onlineManager.setOnline(false);
});

describe('opening the player of a title', () => {
  it('waits for the position, then stays on it while the title plays on', async () => {
    const { leave, open } = phone();
    leave(300_000);

    const { result } = open();
    const first = result.current.isPending;
    await waitFor(() => expect(result.current.isPending).toBe(false));
    leave(900_000);

    expect(first).toBe(true);
    expect(result.current.data?.positionMs).toBe(300_000);
  });

  it('looks for it again the next time', async () => {
    const { leave, open } = phone();
    leave(300_000);
    const before = open();
    await waitFor(() => expect(before.result.current.isPending).toBe(false));
    before.unmount();
    leave(900_000);
    await new Promise((resolve) => setTimeout(resolve));

    const { result } = open();

    await waitFor(() => expect(result.current.data?.positionMs).toBe(900_000));
  });
});
