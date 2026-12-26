import type { RoomSession } from '@kromatv/core';
import { windowWidth } from '@kromatv/ui/testing';
import { heldRoom } from '@kromatv/core/test';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  drawn,
  member,
  press,
  STAGED_MEMBERS,
  stagedRoom,
  watcher,
} from '#app/features/together/room/room-chrome.fixture';
import { RoomPanel } from '#app/features/together/room/room-panel.component';
import { RoomPill } from '#app/features/together/room/room-pill.component';

const ANA = watcher('u-ana', 'Ana');

const running: RoomSession[] = [];

function staged(options: Parameters<typeof stagedRoom>[0] = {}) {
  const room = stagedRoom(options);
  running.push(room.session);
  return room;
}

const field = () => screen.getByRole('textbox', { name: 'Write a message' });

const write = (text: string) => {
  fireEvent.change(field(), { target: { value: text } });
};

const tap = (name: string) =>
  act(() => {
    press(screen.getByRole('button', { name }));
  });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the room pill', () => {
  it('opens the room panel beside the picture', () => {
    const { open } = staged();

    open();

    expect([screen.getByText('picture'), screen.getByText('No messages yet.')]).toEqual([
      expect.anything(),
      expect.anything(),
    ]);
  });

  it('closes the room panel when pressed again', () => {
    const { open } = staged();
    open();

    open();

    expect(screen.queryByText('No messages yet.')).toBeNull();
  });

  it('says there are new messages once someone else wrote', () => {
    const { wrote, pill } = staged();

    wrote('Popcorn?');

    expect(pill().getAttribute('aria-label')).toBe('New messages');
  });

  it('has nothing new once the panel showed the messages', () => {
    const { wrote, open, pill } = staged();
    wrote('Popcorn?');

    open();

    expect(pill().getAttribute('aria-label')).toBe('3 people watching');
  });

  it('shows the faces of three people where there is room', () => {
    windowWidth(844);
    const { pill } = staged();

    expect(pill().textContent).toBe('MAANBE3');
  });

  it('shows one on a phone held upright, and how many watch', () => {
    windowWidth(390);
    const { pill } = staged();

    expect(pill().textContent).toBe('MA3');
  });

  it('draws nothing without a room', () => {
    drawn(<RoomPill session={null} kids={false} />);

    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('the head of the room panel', () => {
  it('closes the panel', () => {
    const { open } = staged();
    open();

    tap('Close');

    expect(screen.queryByText('No messages yet.')).toBeNull();
  });

  it('leaves the room from its people, and the panel with it', async () => {
    const { open, together } = staged();
    open();
    const [, faces] = screen.getAllByRole('button', { name: '3 people watching' });
    act(() => {
      if (faces) {
        press(faces);
      }
    });

    tap('Leave');

    await waitFor(() =>
      expect(together.leave.mock.calls).toEqual([['room-1', expect.any(String)]]),
    );
    expect(screen.queryByText('No messages yet.')).toBeNull();
  });

  it('shuts once the room is over', () => {
    const { open, send } = staged();
    open();

    act(() => {
      send({ type: 'together.room', room: heldRoom({ phase: 'ended', seq: 9 }) });
    });

    expect(screen.queryByText('No messages yet.')).toBeNull();
  });
});

describe('the conversation in the room panel', () => {
  it('names someone else once above the messages they wrote in a row', () => {
    const { open, wrote } = staged();
    open();

    wrote('Popcorn?');
    wrote('Salted');

    expect([screen.getAllByText('Ana').length, screen.getByText('Salted')]).toEqual([
      1,
      expect.anything(),
    ]);
  });

  it('says what someone did to the room, and where', () => {
    const { open, send } = staged();
    open();

    act(() => {
      send({
        type: 'together.room',
        room: heldRoom({
          seq: 6,
          anchor: { positionMs: 61_000, atServerMs: 0 },
          members: STAGED_MEMBERS,
        }),
        change: { by: ANA, kind: 'seek' },
      });
    });

    expect(screen.getByText('Ana jumped to 1:01')).toBeTruthy();
  });

  it('leaves a reaction out of the conversation, which shows over the picture', () => {
    const { open, send } = staged();
    open();

    act(() => {
      send({ type: 'together.reaction', roomId: 'room-1', by: ANA, reaction: 'fire' });
    });

    expect(screen.queryByLabelText('Ana reacted: Fire')).toBeNull();
  });

  it('keeps what the viewer sent, once the server took it', async () => {
    const { open, together } = staged();
    open();
    write('  Salted  ');

    tap('Send');

    expect(await screen.findByText('Salted')).toBeTruthy();
    expect(together.message.mock.calls).toEqual([['room-1', 'Salted']]);
  });

  it('sends what is written on Enter, and empties the field', async () => {
    const { open, together } = staged();
    open();
    write('Popcorn?');

    fireEvent.keyDown(field(), { key: 'Enter' });

    await waitFor(() => expect(together.message).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(field()).toHaveProperty('value', ''));
  });

  it('offers Send only once there is something to send', () => {
    const { open, together } = staged();
    open();

    write('   ');
    fireEvent.keyDown(field(), { key: 'Enter' });

    expect(together.message).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  });

  it('says when a message could not be sent, and keeps it written', async () => {
    const { open, together } = staged();
    together.message.mockImplementationOnce(() => Promise.reject(new Error('refused')));
    open();
    write('Popcorn?');

    tap('Send');

    expect(await screen.findByText("Couldn't send the message. Try again.")).toBeTruthy();
    expect(field()).toHaveProperty('value', 'Popcorn?');
  });

  it('sends a reaction with one press', async () => {
    const { open, together } = staged();
    open();

    tap('Fire');

    await waitFor(() => expect(together.react.mock.calls).toEqual([['room-1', 'fire']]));
  });

  it('says when a reaction could not be sent', async () => {
    const { open, together } = staged();
    together.react.mockImplementationOnce(() => Promise.reject(new Error('refused')));
    open();

    tap('Love');

    expect(await screen.findByText("Couldn't send the reaction.")).toBeTruthy();
  });

  it('reads every message that comes while it shows', () => {
    const { open, wrote, pill } = staged();
    open();

    wrote('Popcorn?');

    expect(pill().getAttribute('aria-label')).toBe('3 people watching');
  });
});

describe('the room panel of a Kids profile', () => {
  it('lists who is here in place of the messages, and offers no field', () => {
    const { open } = staged({ kids: true });

    open();

    expect([
      screen.getByText('Messages are off on this profile'),
      screen.getByText('Ben'),
      screen.queryByRole('textbox'),
    ]).toEqual([expect.anything(), expect.anything(), null]);
  });

  it('still offers the reactions', () => {
    const { open } = staged({ kids: true });

    open();

    expect(screen.getByRole('button', { name: 'Love' })).toBeTruthy();
  });
});

describe('a room panel for someone not in the room', () => {
  it('draws nothing without a room', () => {
    drawn(<RoomPanel session={null} viewer={ANA.userId} kids={false} title="Dune" />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws nothing', () => {
    const { open } = staged({ members: [member('u-ana', 'Ana')] });

    open();

    expect(screen.queryByText('No messages yet.')).toBeNull();
  });
});
