// @vitest-environment jsdom

import { DeviceId } from '@kromatv/client';
import { ItemId } from '@kromatv/client/media';
import { startedSession } from '@kromatv/core/test';
import type { CastFailure } from '@kromatv/ui';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePlayOn } from './use-play-on.hook';

const hold = vi.hoisted(() => ({ playOn: vi.fn() }));

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => ({ playOn: hold.playOn }),
}));

const SALON = DeviceId.parse('tv-salon-01');
const CHROMECAST = DeviceId.parse('googlecast.salon');
const PLAYED = { itemId: ItemId.parse('m1'), positionMs: 42_000 };

async function sent(to: DeviceId, failure: CastFailure | null = null) {
  hold.playOn.mockResolvedValue(failure);
  const { session, together } = startedSession();
  const { result } = renderHook(() => usePlayOn(session));
  const answer = await result.current(to, PLAYED);
  const { phase } = session.snapshot().room;
  session.stop();
  return { answer, phase, together };
}

afterEach(() => {
  hold.playOn.mockReset();
});

describe('usePlayOn', () => {
  it('goes on in the room on a television with KROMA, and stops here without leaving it', async () => {
    const { answer, phase, together } = await sent(SALON);

    expect(hold.playOn).toHaveBeenCalledWith(SALON, 'm1', { positionMs: 42_000, roomId: 'room-1' });
    expect(answer).toBeNull();
    expect(phase).toBe('ended');
    expect(together.leave).not.toHaveBeenCalled();
  });

  it('plays alone on a Google Cast device, and leaves the room to this player', async () => {
    const { phase } = await sent(CHROMECAST);

    expect(hold.playOn).toHaveBeenCalledWith(CHROMECAST, 'm1', {
      positionMs: 42_000,
      roomId: undefined,
    });
    expect(phase).toBe('paused');
  });

  it('goes on here when the television could not take it', async () => {
    const { answer, phase } = await sent(SALON, 'cast.gone');

    expect(answer).toBe('cast.gone');
    expect(phase).toBe('paused');
  });

  it('plays from a player with no room as before', async () => {
    hold.playOn.mockResolvedValue(null);
    const { result } = renderHook(() => usePlayOn(null));

    await result.current(SALON, PLAYED);

    expect(hold.playOn).toHaveBeenCalledWith(SALON, 'm1', {
      positionMs: 42_000,
      roomId: undefined,
    });
  });
});
