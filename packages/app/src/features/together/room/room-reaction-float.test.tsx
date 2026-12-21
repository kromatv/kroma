// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import type { RoomSession } from '@kromatv/core';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawn } from '#app/features/together/room/room-chrome.fixture';
import { RoomReactionFloat } from '#app/features/together/room/room-reaction-float.component';
import { heldRoom, startedSession } from '#app/features/together/room/room.fixture';

const ANA = { userId: 'u-ana', name: 'Ana' };
const MAX = { userId: 'u-max', name: 'Max' };
const BEN = { userId: 'u-ben', name: 'Ben' };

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

const glide = (label: string, up: number) => {
  let node: HTMLElement | null = screen.getByLabelText(label);
  for (let step = 0; step < up; step += 1) {
    node = node?.parentElement ?? null;
  }
  return node;
};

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
    const { reacted, send } = watching();
    reacted(ANA);

    act(() => {
      send({ type: 'together.room', room: heldRoom({ phase: 'ended', seq: 5 }) });
    });

    expect(screen.queryByText('Ana')).toBeNull();
  });

  it('draws nothing without a room', () => {
    drawn(<RoomReactionFloat session={null} viewer={VIEWER} />);

    expect(document.querySelector('[aria-live]')).toBeNull();
  });

  it('shows reactions sent close together side by side', () => {
    const { reacted } = watching();

    reacted(ANA, 'heart');
    reacted(BEN, 'fire');

    expect([
      screen.getByLabelText('Ana reacted: Love'),
      screen.getByLabelText('Ben reacted: Fire'),
    ]).toEqual([expect.anything(), expect.anything()]);
  });

  it('keeps a later reaction once an earlier one is gone', () => {
    const { reacted } = watching();
    reacted(ANA);
    after(1000);
    reacted(BEN);

    after(1500);

    expect([screen.queryByText('Ana'), screen.getByText('Ben')]).toEqual([null, expect.anything()]);
  });

  it('leaves still what was sent before it showed', () => {
    const started = startedSession();
    running.push(started.session);
    act(() => {
      started.send({ type: 'together.reaction', roomId: 'room-1', by: ANA, reaction: 'heart' });
    });

    drawn(<RoomReactionFloat session={started.session} viewer={VIEWER} />);

    expect(screen.queryByText('Ana')).toBeNull();
  });

  it('comes in at the foot of its lane', () => {
    const { reacted } = watching();

    reacted(ANA);

    expect(glide('Ana reacted: Love', 2)?.style.transform).toBe('translateX(0px) translateY(0px)');
  });

  it('floats up from where it came in', () => {
    const { reacted } = watching();
    reacted(ANA);

    after(16);

    expect(glide('Ana reacted: Love', 2)?.style.transform).toContain('translateY(-160px)');
  });

  it('fades in the last moments of its two seconds', () => {
    const { reacted } = watching();
    reacted(ANA);
    after(1199);
    const before = glide('Ana reacted: Love', 1)?.style.opacity;

    after(1);

    expect([before, glide('Ana reacted: Love', 1)?.style.opacity]).toEqual(['1', '0']);
  });
});
