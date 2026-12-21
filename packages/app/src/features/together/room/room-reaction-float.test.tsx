// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import type { RoomSession } from '@kromatv/core';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawn } from '#app/features/together/room/room-chrome.fixture';
import { RoomReactionFloat } from '#app/features/together/room/room-reaction-float.component';
import { startedSession } from '#app/features/together/room/room.fixture';

const ANA = { userId: 'u-ana', name: 'Ana' };
const MAX = { userId: 'u-max', name: 'Max' };

const VIEWER = UserId.parse('u-max');

const running: RoomSession[] = [];

function watching() {
  const started = startedSession();
  running.push(started.session);
  drawn(<RoomReactionFloat session={started.session} viewer={VIEWER} />);
  const reacted = (by: object, reaction = 'heart') => {
    act(() => {
      started.send({ type: 'together.reaction', roomId: 'room-1', by, reaction });
    });
  };
  return { reacted, ...started };
}

const after = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('a reaction floating over the picture of a room', () => {
  it('shows the reaction someone sent, with their name', () => {
    const { reacted } = watching();

    reacted(ANA, 'fire');

    expect([screen.getByLabelText('Ana reacted: Fire'), screen.getByText('Ana')]).toEqual([
      expect.anything(),
      expect.anything(),
    ]);
  });

  it('still shows just short of two seconds', () => {
    const { reacted } = watching();
    reacted(ANA);

    after(1999);

    expect(screen.getByText('Ana')).toBeTruthy();
  });

  it('is gone two seconds after it showed', () => {
    const { reacted } = watching();
    reacted(ANA);

    after(2000);

    expect(screen.queryByText('Ana')).toBeNull();
  });

  it('gives the same reaction sent again its own two seconds', () => {
    const { reacted } = watching();
    reacted(ANA);
    after(1500);
    reacted(ANA);

    after(1500);

    expect(screen.getByText('Ana')).toBeTruthy();
  });

  it("never shows a reaction of the viewer as someone else's", () => {
    const { reacted } = watching();

    reacted(MAX);

    expect(screen.queryByText('Max')).toBeNull();
  });

  it('is gone once the room is over', () => {
    const { reacted, session } = watching();
    reacted(ANA);

    act(() => {
      session.stop();
    });

    expect(screen.queryByText('Ana')).toBeNull();
  });

  it('draws nothing without a room', () => {
    drawn(<RoomReactionFloat session={null} viewer={VIEWER} />);

    expect(document.querySelector('[aria-live]')).toBeNull();
  });

  it('floats from the top it is given', () => {
    const started = startedSession();
    running.push(started.session);
    drawn(<RoomReactionFloat session={started.session} viewer={VIEWER} top={96} />);

    act(() => {
      started.send({ type: 'together.reaction', roomId: 'room-1', by: ANA, reaction: 'heart' });
    });

    expect(document.querySelector<HTMLElement>('[aria-live="polite"]')?.style.top).toBe('96px');
  });
});
