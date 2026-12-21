// @vitest-environment jsdom

import type { RoomSession } from '@kromatv/core';
import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawn, member, press } from '#app/features/together/room/room-chrome.fixture';
import { RoomPeople } from '#app/features/together/room/room-people.component';
import { heldRoom, startedSession } from '#app/features/together/room/room.fixture';

const FIVE = [
  member('u-max', 'Max Roy'),
  member('u-ana', 'Ana Lima'),
  member('u-ben', 'Ben Ode'),
  member('u-cleo', 'Cleo Park'),
  member('u-dan', 'Dan Moss'),
];

const running: RoomSession[] = [];

function inRoom(members = FIVE) {
  const started = startedSession(heldRoom({ members }));
  running.push(started.session);
  drawn(<RoomPeople session={started.session} title="Dune" />);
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

describe('the people pill of a player in a room', () => {
  it('draws nothing without a room', () => {
    drawn(<RoomPeople session={null} title="Dune" />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows the first three faces and how many watch', () => {
    inRoom();

    const pill = screen.getByRole('button', { name: '5 people watching' });

    expect(['MR', 'AL', 'BO'].map((face) => within(pill).queryByText(face) !== null)).toEqual([
      true,
      true,
      true,
    ]);
    expect(within(pill).queryByText('CP')).toBeNull();
    expect(within(pill).getByText('5')).toBeTruthy();
  });

  it('names one person in the singular', () => {
    inRoom([member('u-max', 'Max Roy')]);

    expect(screen.getByRole('button', { name: '1 person watching' })).toBeTruthy();
  });

  it('goes once the person left the room', async () => {
    const { session } = inRoom();

    await act(async () => {
      await session.leave();
    });

    expect(screen.queryByRole('button', { name: '5 people watching' })).toBeNull();
  });

  it('keeps the sheet of who watches closed until pressed', () => {
    inRoom();

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the sheet of who watches when pressed', () => {
    inRoom();

    press(screen.getByRole('button', { name: '5 people watching' }));

    expect(screen.getByRole('dialog', { name: 'Watch together' })).toBeTruthy();
  });

  it('closes the sheet when it is dismissed', () => {
    inRoom();
    press(screen.getByRole('button', { name: '5 people watching' }));

    press(screen.getByLabelText('Close'));

    expect(screen.queryByRole('dialog', { name: 'Watch together' })).toBeNull();
  });
});
