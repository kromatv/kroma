// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import type { RoomSession } from '@kromatv/core';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawn, member, press, watcher } from '#app/features/together/room/room-chrome.fixture';
import { RoomMessages } from '#app/features/together/room/room-messages.component';
import { heldRoom, startedSession } from '#app/features/together/room/room.fixture';

const ANA = watcher('u-ana', 'Ana');
const MAX = watcher('u-max', 'Max');

const VIEWER = UserId.parse('u-max');

const running: RoomSession[] = [];

function inRoom({ kids = false, viewer = VIEWER } = {}) {
  const started = startedSession(
    heldRoom({ members: [member('u-max', 'Max'), member('u-ana', 'Ana')] }),
  );
  running.push(started.session);
  drawn(<RoomMessages session={started.session} viewer={viewer} kids={kids} />);
  const wrote = (text: string) => {
    act(() => {
      started.send({ type: 'together.message', roomId: 'room-1', by: ANA, text, atMs: 5 });
    });
  };
  return { wrote, ...started };
}

const button = (name: string) => screen.getByRole('button', { name });

function readAndClose() {
  press(button('New messages'));
  press(screen.getByLabelText('Close'));
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the messages button of a player in a room', () => {
  it('draws nothing without a room', () => {
    drawn(<RoomMessages session={null} viewer={VIEWER} kids={false} />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws nothing for a Kids profile', () => {
    inRoom({ kids: true });

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws nothing for someone who is not in the room', () => {
    inRoom({ viewer: UserId.parse('u-zed') });

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('goes once the person left the room', async () => {
    const { session } = inRoom();

    await act(async () => {
      await session.leave();
    });

    expect(screen.queryByRole('button', { name: 'Messages' })).toBeNull();
  });

  it('shows no dot while nobody wrote', () => {
    inRoom();

    expect(button('Messages')).toBeTruthy();
  });

  it('shows a dot once someone else wrote', () => {
    const { wrote } = inRoom();

    wrote('Popcorn?');

    expect(button('New messages')).toBeTruthy();
  });

  it('shows no dot for what the viewer wrote', async () => {
    const { session } = inRoom();

    await act(async () => {
      await session.message('Popcorn?', MAX);
    });

    expect(button('Messages')).toBeTruthy();
  });

  it('opens the messages when pressed', () => {
    const { wrote } = inRoom();
    wrote('Popcorn?');

    press(button('New messages'));

    expect([
      screen.getByRole('dialog', { name: 'Messages' }),
      screen.getByText('Popcorn?'),
    ]).toEqual([expect.anything(), expect.anything()]);
  });

  it('clears the dot once the messages were opened', () => {
    const { wrote } = inRoom();
    wrote('Popcorn?');

    readAndClose();

    expect(button('Messages')).toBeTruthy();
  });

  it('shows the dot again for a message that came once they were read', () => {
    const { wrote } = inRoom();
    wrote('Popcorn?');
    readAndClose();

    wrote('Salted?');

    expect(button('New messages')).toBeTruthy();
  });

  it('shows no dot for a message read while they were open', () => {
    const { wrote } = inRoom();
    press(button('Messages'));
    wrote('Popcorn?');

    press(screen.getByLabelText('Close'));

    expect(button('Messages')).toBeTruthy();
  });

  it('lists what the viewer sent among the messages', async () => {
    inRoom();
    press(button('Messages'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Popcorn?' } });

    press(button('Send'));

    expect(await screen.findByText('Popcorn?')).toBeTruthy();
  });
});
