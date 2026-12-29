import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { type ReactNode, useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  type ResolvedStart,
  useResolvedStart,
} from '#tv/features/playback/player/use-resolved-start.hook';
import { type PlayerRoom, PlayerRoomContext } from '#tv/features/playback/room/player-room';
import { pendingAnswer } from '#tv/shared/pending-answer.fixture';
import { movie } from '#tv/shared/playback/engine.fixture';
import { PlayerDockProvider, PlayerSlot, usePlayerSlot } from '#tv/shared/playback/player-dock';
import type { Playing } from '#tv/shared/playback/playing';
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

function startIn(playing: Playing, client: KromaClient, room: PlayerRoom | null = null) {
  const seen = vi.fn<(start: ResolvedStart) => void>();
  const Screen = () => {
    const opened = useResolvedStart(client, usePlayerSlot().item);
    useEffect(() => seen(opened));
    return null;
  };
  const slot = (top: Playing) => (
    <PlayerRoomContext value={room}>
      <PlayerDockProvider>
        <PlayerSlot top={top} Screen={Screen} />
      </PlayerDockProvider>
    </PlayerRoomContext>
  );
  const { rerender } = render(slot(playing));
  return { seen: () => seen.mock.lastCall?.[0], play: (next: Playing) => rerender(slot(next)) };
}

describe('useResolvedStart', () => {
  it('opens where the person left off, and says so', async () => {
    const { result } = start(signedIn(async () => LEFT_AT));
    expect(result.current.startSec).toBeNull();

    await waitFor(() => expect(result.current.startSec).toBe(90));

    expect(result.current.resumedAt).toBe(90);
  });

  it('reads the answer that came late to the screen before the player, without asking again', async () => {
    const { answer, land } = pendingAnswer<typeof LEFT_AT>();
    const itemProgress = vi.fn<ItemProgress>(() => answer);
    const client = signedIn(itemProgress);
    await askWhereLeft(client, ITEM, 0);

    const { result } = start(client);
    await act(async () => land(LEFT_AT));

    await waitFor(() => expect(result.current).toMatchObject({ startSec: 90, resumedAt: 90 }));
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

  it('opens where the screen before the player was told, without asking again', () => {
    const itemProgress = vi.fn<ItemProgress>(async () => LEFT_AT);

    const player = startIn({ item: ITEM, startSec: 42 }, signedIn(itemProgress));

    expect(player.seen()).toMatchObject({ startSec: 42, resumedAt: 42 });
    expect(itemProgress).not.toHaveBeenCalled();
  });

  it('keeps where it opened once the way it was opened no longer says', () => {
    const itemProgress = vi.fn<ItemProgress>(async () => LEFT_AT);
    const player = startIn({ item: ITEM, startSec: 42 }, signedIn(itemProgress));

    player.play({ item: ITEM });

    expect(player.seen()).toMatchObject({ startSec: 42 });
    expect(itemProgress).not.toHaveBeenCalled();
  });

  it('opens where the room is, whatever the screen before the player was told', () => {
    const room = { session: null, startSec: 7, see: vi.fn() };

    const player = startIn({ item: ITEM, startSec: 42 }, signedIn(vi.fn()), room);

    expect(player.seen()).toMatchObject({ startSec: 7, resumedAt: null });
  });

  it('opens a rebuilt stream where it is told to', () => {
    const { result } = start(fakeClient());

    act(() => result.current.setStartSec(17));

    expect(result.current.startSec).toBe(17);
  });
});
