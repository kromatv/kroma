// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const account = vi.hoisted((): { user: { id: string; kids: boolean } | null } => ({
  user: { id: 'u-max', kids: false },
}));

vi.mock('#mobile/lib/session', () => ({ useSession: () => account }));

const { useRoomViewer } = await import('#mobile/player/room/player-room');

beforeEach(() => {
  account.user = { id: 'u-max', kids: false };
});

describe('who watches in the room of a phone player', () => {
  it('is the signed-in viewer, with no session outside a room', () => {
    const { result } = renderHook(() => useRoomViewer());

    expect(result.current).toEqual({ session: null, viewer: 'u-max', kids: false });
  });

  it('is no one while no one is signed in', () => {
    account.user = null;

    const { result } = renderHook(() => useRoomViewer());

    expect(result.current).toEqual({ session: null, viewer: null, kids: false });
  });
});
