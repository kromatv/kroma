import { RoomLink } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { press, stagedRoom, watcher } from '#app/features/together/room/room-chrome.fixture';

const OTHERS = [watcher('u-ana', 'Ana'), watcher('u-eve', 'Eve'), watcher('u-fay', 'Fay')];

const linked = async () => RoomLink.parse({ key: 'k-1' });

const running: RoomSession[] = [];

function staged(options: Parameters<typeof stagedRoom>[0] = { people: OTHERS }) {
  const room = stagedRoom(options);
  running.push(room.session);
  room.open();
  return room;
}

const tap = (name: string) =>
  act(() => {
    press(screen.getByRole('button', { name }));
  });

const seePeople = () => {
  const [, faces] = screen.getAllByRole('button', { name: '3 people watching' });
  act(() => {
    if (faces) {
      press(faces);
    }
  });
};

async function inviting(options: Parameters<typeof stagedRoom>[0] = { people: OTHERS }) {
  const room = staged(options);
  tap('Invite');
  await screen.findByRole('checkbox', { name: 'Eve' });
  return room;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the people in the room panel', () => {
  it('lists everyone with what their player is doing', () => {
    staged();

    seePeople();

    expect(
      ['Watching', 'Loading', 'Away'].map((status) => screen.getByText(status).textContent),
    ).toEqual(['Watching', 'Loading', 'Away']);
  });

  it('says that everyone controls the picture, under the title watched', () => {
    staged();

    seePeople();

    expect([
      screen.getByText('Everyone can play, pause and skip. There is no host.'),
      screen.getByText('Dune'),
    ]).toEqual([expect.anything(), expect.anything()]);
  });

  it('keeps its title and the title watched to one line each', () => {
    staged();

    seePeople();

    expect(
      ['People', 'Dune'].map((text) => getComputedStyle(screen.getByText(text)).textOverflow),
    ).toEqual(['ellipsis', 'ellipsis']);
  });

  it('draws Invite and Leave as actions, with no chevron', () => {
    staged();

    seePeople();

    expect([
      screen.getByRole('button', { name: 'Leave' }),
      document.querySelector('.tabler-icon-chevron-right'),
    ]).toEqual([expect.anything(), null]);
  });

  it('goes back to the conversation', () => {
    staged();
    seePeople();

    tap('Back');

    expect(screen.getByText('No messages yet.')).toBeTruthy();
  });

  it('closes the panel', () => {
    staged();
    seePeople();

    tap('Close');

    expect(screen.queryByText('Everyone can play, pause and skip. There is no host.')).toBeNull();
  });

  it('leaves the room', async () => {
    const { together } = staged();
    seePeople();

    tap('Leave');

    await waitFor(() =>
      expect(together.leave.mock.calls).toEqual([['room-1', expect.any(String)]]),
    );
  });

  it('opens the people who may still join', async () => {
    staged();
    seePeople();

    tap('Invite');

    expect(await screen.findByRole('checkbox', { name: 'Fay' })).toBeTruthy();
  });
});

describe('inviting from the room panel', () => {
  it('lists the people who may watch and are not in the room yet', async () => {
    await inviting();

    expect(screen.queryByRole('checkbox', { name: 'Ana' })).toBeNull();
  });

  it('counts the people already here out of the places left', async () => {
    await inviting();

    expect(screen.getByText('Invite up to 5 people.')).toBeTruthy();
  });

  it('holds Invite back until someone is picked', async () => {
    await inviting();

    expect(screen.getByRole('button', { name: 'Invite' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
  });

  it('invites the people picked, then lists who is here again', async () => {
    const { sent } = await inviting();
    act(() => {
      press(screen.getByRole('checkbox', { name: 'Eve' }));
    });

    tap('Invite');

    await waitFor(() => expect(screen.getByText('Loading')).toBeTruthy());
    expect(sent.mock.calls).toEqual([['room-1', ['u-eve']]]);
  });

  it('says it could not invite when the server refuses', async () => {
    await inviting({ people: OTHERS, invite: () => Promise.reject(new Error('refused')) });
    act(() => {
      press(screen.getByRole('checkbox', { name: 'Eve' }));
    });

    tap('Invite');

    expect(await screen.findByText("Couldn't send the invites. Try again.")).toBeTruthy();
  });

  it('goes back to who is here without inviting anyone', async () => {
    const { sent } = await inviting();

    tap('Back');

    expect([screen.getByText('Loading'), sent.mock.calls]).toEqual([expect.anything(), []]);
  });
});

describe('sharing a link to the room', () => {
  it('hands over the link that lets its holder in', async () => {
    const share = vi.fn();
    await inviting({ people: OTHERS, link: linked, share });

    tap('Share a link');

    await waitFor(() => expect(share).toHaveBeenCalledExactlyOnceWith('/together/room-1?key=k-1'));
  });

  it('says so when the server makes no link', async () => {
    const share = vi.fn();
    await inviting({ people: OTHERS, link: () => Promise.reject(new Error('older')), share });

    tap('Share a link');

    expect(await screen.findByText("Couldn't make the link. Try again.")).toBeTruthy();
    expect(share).not.toHaveBeenCalled();
  });

  it('is not offered where nothing can be shared', async () => {
    await inviting();

    expect(screen.queryByRole('button', { name: 'Share a link' })).toBeNull();
  });
});
