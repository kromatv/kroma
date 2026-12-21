// @vitest-environment jsdom

import type { Room } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawn, member, press, watcher } from '#app/features/together/room/room-chrome.fixture';
import { RoomSheet } from '#app/features/together/room/room-sheet.component';
import { heldRoom, startedSession } from '#app/features/together/room/room.fixture';

const WATCHING = [
  member('u-max', 'Max'),
  member('u-ana', 'Ana', 'loading'),
  member('u-ben', 'Ben', 'stalled'),
  member('u-cleo', 'Cleo', 'away'),
  member('u-dan', 'Dan', 'catchingUp'),
];

const OTHERS = [watcher('u-ana', 'Ana'), watcher('u-eve', 'Eve'), watcher('u-fay', 'Fay')];

const refused = async () => Promise.reject(new Error('refused'));

const running: RoomSession[] = [];

function sheet(room: Room, drawing: Parameters<typeof drawn>[1] = {}) {
  const started = startedSession(room);
  running.push(started.session);
  const sent = drawn(
    <RoomSheet session={started.session} room={room} title="Dune" onClose={() => {}} />,
    drawing,
  );
  return { sent, ...started };
}

const row = (name: string) => screen.getByRole('checkbox', { name });

async function inviting(room: Room, drawing: Parameters<typeof drawn>[1] = { people: OTHERS }) {
  const opened = sheet(room, drawing);
  press(screen.getByRole('button', { name: 'Invite' }));
  await screen.findByRole('checkbox', { name: 'Eve' });
  return opened;
}

const seated = (count: number) =>
  heldRoom({ members: Array.from({ length: count }, (_, at) => member(`u-${at}`, `Seat ${at}`)) });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the sheet of who watches in a room', () => {
  it('lists every member, saying only who is still loading and who is away', () => {
    sheet(heldRoom({ members: WATCHING }));

    expect(
      ['Max', 'Ana', 'Ben', 'Cleo', 'Dan'].map((name) => screen.queryByText(name) !== null),
    ).toEqual([true, true, true, true, true]);
    expect(screen.getAllByText('Loading')).toHaveLength(2);
    expect(screen.getAllByText('Away')).toHaveLength(1);
  });

  it('invites from the people who may watch and are not in the room yet', async () => {
    await inviting(heldRoom({ members: WATCHING }));

    expect(screen.queryByRole('checkbox', { name: 'Ana' })).toBeNull();
    expect(row('Fay').getAttribute('aria-checked')).toBe('false');
  });

  it('closes the list once the people in the room and the picks make eight', async () => {
    await inviting(seated(6), { people: [...OTHERS, watcher('u-gus', 'Gus')] });

    press(row('Eve'));
    press(row('Fay'));

    expect(screen.getByText('The session is full.')).toBeTruthy();
    expect(row('Gus').getAttribute('aria-disabled')).toBe('true');
  });

  it('stays open to picks while the room and the picks make fewer than eight', async () => {
    await inviting(seated(6), { people: [...OTHERS, watcher('u-gus', 'Gus')] });

    press(row('Eve'));

    expect(screen.queryByText('The session is full.')).toBeNull();
    expect(row('Gus').getAttribute('aria-disabled')).toBeNull();
  });

  it('holds Invite back until someone is picked', async () => {
    await inviting(seated(2));

    expect(screen.getByRole('button', { name: 'Invite' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
  });

  it('invites the people picked, then lists who watches again', async () => {
    const { sent } = await inviting(seated(2));
    press(row('Eve'));

    press(screen.getByRole('button', { name: 'Invite' }));

    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Eve' })).toBeNull());
    expect(sent.mock.calls).toEqual([['room-1', ['u-eve']]]);
    expect(screen.getByText('Seat 1')).toBeTruthy();
  });

  it('keeps the list and says it could not invite when the server refuses', async () => {
    await inviting(seated(2), { people: OTHERS, invite: refused });
    press(row('Eve'));

    press(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByText("Couldn't send the invites. Try again.")).toBeTruthy();
    expect(row('Eve').getAttribute('aria-checked')).toBe('true');
  });

  it('goes back to who watches without inviting anyone', async () => {
    const { sent } = await inviting(seated(2));

    press(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByText('Seat 1')).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });

  it('leaves the room on Leave', async () => {
    const { session, together } = sheet(seated(2));

    await act(async () => {
      press(screen.getByRole('button', { name: 'Leave' }));
    });

    expect(together.leave.mock.calls).toEqual([['room-1']]);
    expect(session.snapshot().room.phase).toBe('ended');
  });
});
