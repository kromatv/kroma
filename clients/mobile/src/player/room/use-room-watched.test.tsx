// @vitest-environment jsdom
import { heldRoom } from '@kromatv/core/test';
import { ItemId } from '@kromatv/client/media';
import { type Room, RoomId, RoomMember } from '@kromatv/client/together';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ room: vi.fn<(roomId: string) => Promise<Room>>() }));

const account = vi.hoisted((): { user: { id: string } | null } => ({ user: { id: 'u-max' } }));

vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ together: server }),
  useSession: () => account,
}));

const { useRoomWatched } = await import('#mobile/player/room/use-room-watched.hook');

const WATCHING = heldRoom({
  members: [RoomMember.parse({ userId: 'u-max', name: 'Max', state: 'watching' })],
});

function watched(itemId: string) {
  const cache = new QueryClient();
  const wrapper = ({ children }: { children?: ReactNode }) => (
    <QueryClientProvider client={cache}>{children}</QueryClientProvider>
  );
  return renderHook(() => useRoomWatched(RoomId.parse('room-1'), ItemId.parse(itemId)), {
    wrapper,
  });
}

beforeEach(() => {
  account.user = { id: 'u-max' };
  server.room.mockResolvedValue(WATCHING);
});

describe('useRoomWatched', () => {
  it('opens the room the viewer watches the title in', async () => {
    const { result } = watched('m1');

    await waitFor(() => expect(result.current.data).toEqual(WATCHING));
  });

  it('opens nothing when the room plays another title', async () => {
    const { result } = watched('m2');

    await waitFor(() => expect(result.current.data).toBeNull());
  });

  it('opens nothing while no one is signed in', async () => {
    account.user = null;

    const { result } = watched('m1');

    await waitFor(() => expect(result.current.data).toBeNull());
  });

  it('says at once that the room could not be read', async () => {
    server.room.mockRejectedValue(new Error('offline'));

    const { result } = watched('m1');

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
