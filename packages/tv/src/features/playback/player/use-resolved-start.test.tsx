import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useResolvedStart } from '#tv/features/playback/player/use-resolved-start.hook';
import { type PlayerRoom, PlayerRoomContext } from '#tv/features/playback/room/player-room';
import { pendingAnswer } from '#tv/shared/pending-answer.fixture';
import { movie } from '#tv/shared/playback/engine.fixture';
import { askWhereLeft } from '#tv/shared/playback/where-left';

const ITEM = movie('m1');
const LEFT_AT = {
  itemId: ITEM.id,
  positionMs: 90_000,
  durationMs: 360_000,
  updatedAt: '2026-01-01T00:00:00Z',
};

type ItemProgress = KromaClient['playback']['itemProgress'];

function signedIn(itemProgress: ItemProgress) {
  return Object.assign(fakeClient({ playback: { itemProgress } }), { hasAuth: true });
}

function start(client: KromaClient, room: PlayerRoom | null = null) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <PlayerRoomContext value={room}>{children}</PlayerRoomContext>
  );
  return renderHook(() => useResolvedStart(client, ITEM), { wrapper });
}

describe('useResolvedStart', () => {
  it('opens where the person left off, and says so', async () => {
    const { result } = start(signedIn(async () => LEFT_AT));
    expect(result.current.startSec).toBeNull();

    await waitFor(() => expect(result.current.startSec).toBe(90));

    expect(result.current.resumedAt).toBe(90);
  });

  it('opens where it was said the person left off as they pressed Play, without asking again', async () => {
    const itemProgress = vi.fn<ItemProgress>(async () => LEFT_AT);
    const client = signedIn(itemProgress);

    askWhereLeft(client, ITEM);
    const { result } = start(client);

    await waitFor(() => expect(result.current.startSec).toBe(90));
    expect(itemProgress).toHaveBeenCalledOnce();
  });

  it('opens at the start when the server cannot say', async () => {
    const { result } = start(signedIn(() => Promise.reject(new Error('down'))));

    await waitFor(() => expect(result.current.startSec).toBe(0));

    expect(result.current.resumedAt).toBeNull();
  });

  it('stops waiting for the server after four seconds', async () => {
    vi.useFakeTimers();
    const { answer, land } = pendingAnswer<typeof LEFT_AT>();
    const { result } = start(signedIn(() => answer));

    await act(() => vi.advanceTimersByTimeAsync(3999));
    expect(result.current.startSec).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(1));
    await act(async () => land(LEFT_AT));

    expect(result.current.startSec).toBe(0);
  });

  it('opens at the start while nobody is signed in', () => {
    const { result } = start(fakeClient());

    expect(result.current.startSec).toBe(0);
  });

  it('opens a title played in a room where the room is, not where the person left off', () => {
    const itemProgress = vi.fn<ItemProgress>(async () => LEFT_AT);
    const room = { session: null, startSec: 42, see: vi.fn() };

    const { result } = start(signedIn(itemProgress), room);

    expect(result.current).toMatchObject({ startSec: 42, resumedAt: null });
    expect(itemProgress).not.toHaveBeenCalled();
  });

  it('opens a rebuilt stream where it is told to', () => {
    const { result } = start(fakeClient());

    act(() => result.current.setStartSec(17));

    expect(result.current.startSec).toBe(17);
  });
});
