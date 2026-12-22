// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { PeerId, RoomMember } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { heldRoom, startedSession } from '@kromatv/core/test';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomBanner } from '#app/features/together/room/room-banner.component';
import { drawn, press } from '#app/features/together/room/room-chrome.fixture';
import { RoomPanelProvider, useRoomPanel } from '#app/features/together/room/room-panel-state';

const ANA = { userId: 'u-ana', name: 'Ana' };
const BEN = { userId: 'u-ben', name: 'Ben' };
const MAX = { userId: 'u-max', name: 'Max' };

const VIEWER = UserId.parse('u-max');

const SEATED = RoomMember.array().parse([
  { ...ANA, state: 'watching' },
  { ...MAX, state: 'watching' },
]);

const SENT_AWAY = "Ana started a title you can't watch. You've left the session.";

const running: RoomSession[] = [];

function PanelShown() {
  return useRoomPanel().open ? <span>panel open</span> : null;
}

function watching({ kids = false } = {}) {
  const started = startedSession(heldRoom({ members: SEATED }), VIEWER);
  running.push(started.session);
  drawn(
    <RoomPanelProvider session={started.session}>
      <RoomBanner session={started.session} viewer={VIEWER} kids={kids} />
      <PanelShown />
    </RoomPanelProvider>,
  );
  let seq = started.held.seq;
  const heard = (kind: string, by: object = ANA, positionMs = 30_000) => {
    seq += 1;
    const room = heldRoom({ seq, anchor: { positionMs, atServerMs: 0 }, members: SEATED });
    act(() => {
      started.send({ type: 'together.room', room, change: { by, kind } });
    });
  };
  const leftOut = () => {
    seq += 1;
    const room = heldRoom({ seq, itemId: ItemId.parse('m2'), phase: 'starting' });
    act(() => {
      started.send({ type: 'together.room', room, change: { by: ANA, kind: 'watch' } });
    });
  };
  const moved = () => {
    seq += 1;
    const members = SEATED.map((member) => Object.assign({}, member, { seat: PeerId.parse('tv') }));
    act(() => {
      started.send({ type: 'together.room', room: heldRoom({ seq, members }) });
    });
  };
  const wrote = (text: string, by: object = ANA) => {
    act(() => {
      started.send({ type: 'together.message', roomId: 'room-1', by, text, atMs: 5 });
    });
  };
  return { heard, wrote, leftOut, moved };
}

const after = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

const answered = () => act(() => vi.advanceTimersByTimeAsync(0));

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
    ['watch', 'Ana started the next title'],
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

  it('tells the viewer they watch on another screen now, for six seconds', async () => {
    const { moved } = watching();
    await answered();

    moved();
    after(5999);

    expect(screen.getByText("You're now watching on another screen.")).toBeTruthy();
    after(1);
    expect(screen.queryByText("You're now watching on another screen.")).toBeNull();
  });

  it('tells the viewer a room went on without them to a title they may not watch', () => {
    const { leftOut } = watching();

    leftOut();

    expect(screen.getByText(SENT_AWAY)).toBeTruthy();
  });

  it('gives the viewer twice as long to read why they left', () => {
    const { leftOut } = watching();
    leftOut();

    after(5000);
    const stillShown = screen.queryByText(SENT_AWAY);
    after(1000);

    expect([stillShown, screen.queryByText(SENT_AWAY)]).toEqual([expect.anything(), null]);
  });

  it('draws nothing without a room', () => {
    drawn(<RoomBanner session={null} viewer={VIEWER} kids={false} />);

    expect(document.querySelector('[aria-live]')).toBeNull();
  });
});

describe('the message banner of a player in a room', () => {
  it('shows what someone else wrote, with their name', () => {
    const { wrote } = watching();

    wrote('Popcorn?');

    expect([screen.getByText('Ana'), screen.getByText('Popcorn?')]).toEqual([
      expect.anything(),
      expect.anything(),
    ]);
  });

  it('shows the latest message in place of the one before', () => {
    const { wrote } = watching();
    wrote('Popcorn?');

    wrote('Salted', BEN);

    expect([screen.queryByText('Popcorn?'), screen.getByText('Salted')]).toEqual([
      null,
      expect.anything(),
    ]);
  });

  it('still shows a message just short of five seconds', () => {
    const { wrote } = watching();
    wrote('Popcorn?');

    after(4999);

    expect(screen.getByText('Popcorn?')).toBeTruthy();
  });

  it('is gone five seconds after a message showed', () => {
    const { wrote } = watching();
    wrote('Popcorn?');

    after(5000);

    expect(screen.queryByText('Popcorn?')).toBeNull();
  });

  it('shows a message beside a change', () => {
    const { heard, wrote } = watching();
    heard('pause');

    wrote('Popcorn?');

    expect([screen.getByText('Ana paused'), screen.getByText('Popcorn?')]).toEqual([
      expect.anything(),
      expect.anything(),
    ]);
  });

  it("never shows a message of the viewer as someone else's", () => {
    const { wrote } = watching();

    wrote('Popcorn?', MAX);

    expect(screen.queryByText('Popcorn?')).toBeNull();
  });

  it('shows no message to a Kids profile', () => {
    const { wrote } = watching({ kids: true });

    wrote('Popcorn?');

    expect(screen.queryByText('Popcorn?')).toBeNull();
  });

  it('opens the room panel when pressed', () => {
    const { wrote } = watching();
    wrote('Popcorn?');

    act(() => {
      press(screen.getByRole('button', { name: 'Message from Ana. Open the session' }));
    });

    expect(screen.getByText('panel open')).toBeTruthy();
  });

  it('shows no message while the room panel shows the conversation', () => {
    const { wrote } = watching();
    wrote('Popcorn?');
    act(() => {
      press(screen.getByRole('button', { name: 'Message from Ana. Open the session' }));
    });

    wrote('Salted', BEN);

    expect(screen.queryByText('Salted')).toBeNull();
  });

  it('hangs its banners from the top it is given', () => {
    const started = startedSession();
    running.push(started.session);

    drawn(<RoomBanner session={started.session} viewer={VIEWER} kids={false} top={80} />);

    expect(document.querySelector<HTMLElement>('[aria-live="polite"]')?.style.top).toBe('80px');
  });
});
