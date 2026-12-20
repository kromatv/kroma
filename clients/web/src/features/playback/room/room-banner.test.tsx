// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import type { RoomSession } from '@kromatv/core';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomBanner } from '#web/features/playback/room/room-banner.component';
import { drawn } from '#web/features/playback/room/room-chrome.fixture';
import { heldRoom, startedSession } from '#web/features/playback/room.fixture';

const ANA = { userId: 'u-ana', name: 'Ana' };
const BEN = { userId: 'u-ben', name: 'Ben' };
const MAX = { userId: 'u-max', name: 'Max' };

const VIEWER = UserId.parse('u-max');

const running: RoomSession[] = [];

function watching() {
  const started = startedSession();
  running.push(started.session);
  drawn(<RoomBanner session={started.session} viewer={VIEWER} />);
  let seq = started.held.seq;
  const heard = (kind: string, by: object = ANA, positionMs = 30_000) => {
    seq += 1;
    const room = heldRoom({ seq, anchor: { positionMs, atServerMs: 0 } });
    act(() => {
      started.send({ type: 'together.room', room, change: { by, kind } });
    });
  };
  return { heard };
}

const after = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the banner of a player in a room', () => {
  it.each([
    ['play', 'Ana resumed'],
    ['pause', 'Ana paused'],
    ['join', 'Ana joined'],
    ['leave', 'Ana left'],
    ['stall', 'Waiting for Ana'],
    ['catchUp', 'Ana will catch up'],
  ])('names who did %s', (kind, said) => {
    const { heard } = watching();

    heard(kind);

    expect(screen.getByText(said)).toBeTruthy();
  });

  it('names the time someone jumped to', () => {
    const { heard } = watching();

    heard('seek', ANA, 3_735_000);

    expect(screen.getByText('Ana jumped to 1:02:15')).toBeTruthy();
  });

  it('says nothing of a change it has no words for', () => {
    const { heard } = watching();

    heard('other');

    expect(screen.queryByText(/Ana/)).toBeNull();
  });

  it('says nothing of what the viewer did', () => {
    const { heard } = watching();

    heard('pause', MAX);

    expect(screen.queryByText('Max paused')).toBeNull();
  });

  it('replaces a banner with the next one', () => {
    const { heard } = watching();
    heard('pause');

    heard('play', BEN);

    expect([screen.queryByText('Ana paused'), screen.getByText('Ben resumed')]).toEqual([
      null,
      expect.anything(),
    ]);
  });

  it('is gone three seconds after it showed', () => {
    const { heard } = watching();
    heard('pause');

    after(3000);

    expect(screen.queryByText('Ana paused')).toBeNull();
  });

  it('gives the banner that replaced another its own three seconds', () => {
    const { heard } = watching();
    heard('pause');
    after(2000);
    heard('play', BEN);

    after(2000);

    expect(screen.getByText('Ben resumed')).toBeTruthy();
  });

  it('draws nothing without a room', () => {
    drawn(<RoomBanner session={null} viewer={VIEWER} />);

    expect(document.querySelector('[aria-live]')).toBeNull();
  });
});
