import { KromaApiError } from '@kromatv/client';
import { heldRoom } from '@kromatv/core/test';
import { type Room, RoomId, RoomKey, RoomMember } from '@kromatv/client/together';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({
  room: vi.fn<(roomId: string) => Promise<Room>>(),
  join: vi.fn<(roomId: string) => Promise<Room>>(),
}));

const account = vi.hoisted((): { user: { id: string } | null } => ({ user: { id: 'u-max' } }));

vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ together: server }),
  useSession: () => account,
}));

const { useEnteredRoom } = await import('#mobile/lib/use-entered-room.hook');

const MAX = RoomMember.parse({ userId: 'u-max', name: 'Max', state: 'watching' });

function entered(roomId: RoomId | null, key?: RoomKey) {
  const cache = new QueryClient();
  const wrapper = ({ children }: { children?: ReactNode }) => (
    <QueryClientProvider client={cache}>{children}</QueryClientProvider>
  );
  return renderHook(() => useEnteredRoom(roomId, key), { wrapper });
}

beforeEach(() => {
  account.user = { id: 'u-max' };
  server.room.mockResolvedValue(heldRoom());
  server.join.mockResolvedValue(heldRoom({ seq: 5 }));
});

describe('useEnteredRoom', () => {
  it('joins a room the viewer was only invited to', async () => {
    const { result } = entered(RoomId.parse('room-1'));

    await waitFor(() => expect(result.current.data).toEqual(heldRoom({ seq: 5 })));
    expect(server.join).toHaveBeenCalledWith('room-1');
  });

  it('joins with the key of the link a room nobody invited the viewer to', async () => {
    server.room.mockRejectedValue(new KromaApiError(404, 'room not found'));

    const { result } = entered(RoomId.parse('room-1'), RoomKey.parse('k-1'));

    await waitFor(() => expect(result.current.data).toEqual(heldRoom({ seq: 5 })));
    expect(server.join).toHaveBeenCalledWith('room-1', 'k-1');
  });

  it('opens a room the viewer already watches in as it is', async () => {
    server.room.mockResolvedValue(heldRoom({ members: [MAX] }));

    const { result } = entered(RoomId.parse('room-1'));

    await waitFor(() => expect(result.current.data).toEqual(heldRoom({ members: [MAX] })));
    expect(server.join).not.toHaveBeenCalled();
  });

  it('joins the room while no one is signed in', async () => {
    account.user = null;

    const { result } = entered(RoomId.parse('room-1'));

    await waitFor(() => expect(result.current.data).toEqual(heldRoom({ seq: 5 })));
  });

  it('says at once that the room could not be read', async () => {
    server.room.mockRejectedValue(new Error('offline'));

    const { result } = entered(RoomId.parse('room-1'));

    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it('opens nothing once the room is over', async () => {
    server.room.mockResolvedValue(heldRoom({ phase: 'ended' }));

    const { result } = entered(RoomId.parse('room-1'));

    await waitFor(() => expect(result.current.data).toBeNull());
  });

  it('opens nothing for a link that names no room', async () => {
    const { result } = entered(null);

    await waitFor(() => expect(result.current.data).toBeNull());
    expect(server.room).not.toHaveBeenCalled();
  });
});
