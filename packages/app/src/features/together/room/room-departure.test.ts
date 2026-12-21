import { ItemId } from '@kromatv/client/media';
import type { RoomSession } from '@kromatv/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leaveSoon, stayIn } from '#app/features/together/room/room-departure';
import { heldRoom, startedSession } from '#app/features/together/room/room.fixture';

const ANA = { userId: 'u-ana', name: 'Ana' };

const running: RoomSession[] = [];

function opened(held = heldRoom()) {
  const started = startedSession(held);
  running.push(started.session);
  return started;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('a player opening in the room another player just closed in', () => {
  it('keeps its place in the room', () => {
    const before = opened();
    const after = opened();

    leaveSoon(before.session);
    stayIn(after.session);
    vi.advanceTimersByTime(5000);

    expect(before.together.leave).not.toHaveBeenCalled();
  });

  it('carries on what was said there', () => {
    const before = opened();
    before.send({ type: 'together.message', roomId: 'room-1', by: ANA, text: 'Next!', atMs: 5 });
    const after = opened();

    leaveSoon(before.session);
    stayIn(after.session);

    expect(after.session.chat.snapshot().entries).toMatchObject([{ text: 'Next!' }]);
  });

  it('carries on the move that brought it', () => {
    const moved = heldRoom({ itemId: ItemId.parse('m2'), phase: 'starting', seq: 5 });
    const before = opened();
    before.send({ type: 'together.room', room: moved, change: { by: ANA, kind: 'watch' } });
    const after = opened(moved);

    leaveSoon(before.session);
    stayIn(after.session);

    expect(after.session.snapshot().change).toEqual({ by: ANA, kind: 'watch' });
  });

  it('carries nothing over when the same player opens again', () => {
    const { session, send } = opened();
    send({ type: 'together.message', roomId: 'room-1', by: ANA, text: 'Next!', atMs: 5 });

    leaveSoon(session);
    stayIn(session);

    expect(session.chat.snapshot().entries).toHaveLength(1);
  });
});
