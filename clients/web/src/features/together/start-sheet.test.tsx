// @vitest-environment jsdom

import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  onTitlePage,
  PEOPLE,
  press,
  startedRoom,
  stubServer,
} from '#web/features/together/start-flow.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { StartSheet } from './start-sheet.component';

const DUNE = mediaItem({ id: 'm1', durationMs: 9_000_000 });

const crowd = (count: number) =>
  Array.from({ length: count }, (_, at) => ({
    userId: `u-${at}`,
    name: `Person ${at}`,
    avatarUrl: null,
  }));

const stopped = (positionMs: number) => ({
  itemId: 'm1',
  positionMs,
  durationMs: 9_000_000,
  updatedAt: '2026-12-01T20:00:00Z',
  resumable: true,
});

const listing = (people: unknown) => ({ 'GET /together/people': () => Response.json(people) });

const row = (name: string) => screen.getByRole('checkbox', { name });

const open = () => onTitlePage(<StartSheet item={DUNE} title="Dune" onClose={() => {}} />);

describe('the sheet that starts watching together', () => {
  it('is titled Watch together, with the title under it', async () => {
    stubServer(listing(PEOPLE));

    await open();

    expect(await screen.findByRole('dialog', { name: 'Watch together' })).toBeTruthy();
    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('lists everyone who may watch the title, nobody picked', async () => {
    stubServer(listing(PEOPLE));

    await open();

    expect(await screen.findByRole('checkbox', { name: 'Ana' })).toBeTruthy();
    expect(row('Ana').getAttribute('aria-checked')).toBe('false');
    expect(row('Ben').getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByText('Nobody else can watch this title.')).toBeNull();
  });

  it('lists the one person who may watch the title', async () => {
    stubServer(listing(crowd(1)));

    await open();

    expect(await screen.findByRole('checkbox', { name: 'Person 0' })).toBeTruthy();
  });

  it('picks a person when their row is pressed, and lets them go on a second press', async () => {
    stubServer(listing(PEOPLE));
    await open();
    press(await screen.findByRole('checkbox', { name: 'Ana' }));
    const picked = row('Ana').getAttribute('aria-checked');

    press(row('Ana'));

    expect(picked).toBe('true');
    expect(row('Ana').getAttribute('aria-checked')).toBe('false');
  });

  it('says nobody else can watch when the list is empty', async () => {
    stubServer(listing([]));

    await open();

    expect(await screen.findByText('Nobody else can watch this title.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'People to invite' })).toBeNull();
  });

  it('closes the other rows and says it is full once seven people are picked', async () => {
    stubServer(listing(crowd(8)));
    await open();
    await screen.findByRole('checkbox', { name: 'Person 0' });

    for (const at of [0, 1, 2, 3, 4, 5, 6]) {
      press(row(`Person ${at}`));
    }

    expect(screen.getByText('The session is full.')).toBeTruthy();
    expect(row('Person 7').getAttribute('aria-disabled')).toBe('true');
    expect(row('Person 6').getAttribute('aria-disabled')).toBeNull();
  });

  it('stays open to picks below seven', async () => {
    stubServer(listing(crowd(8)));
    await open();
    await screen.findByRole('checkbox', { name: 'Person 0' });

    for (const at of [0, 1, 2, 3, 4, 5]) {
      press(row(`Person ${at}`));
    }

    expect(screen.queryByText('The session is full.')).toBeNull();
    expect(row('Person 7').getAttribute('aria-disabled')).toBeNull();
  });

  it('starts from where the viewer stopped, with the people picked, and opens the room', async () => {
    const posted = stubServer({
      ...listing(PEOPLE),
      'GET /progress/m1': () => Response.json(stopped(61_000)),
      'POST /together/rooms': startedRoom('m1'),
    });
    const { router } = await open();
    press(await screen.findByRole('checkbox', { name: 'Ben' }));

    press(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/watch/m1'));
    expect(router.state.location.search).toEqual({ room: 'room-1' });
    expect(posted()).toEqual([{ itemId: 'm1', invite: ['u-ben'], positionMs: 61_000 }]);
  });

  it('starts from the beginning when the title has no position to resume', async () => {
    const posted = stubServer({
      ...listing([]),
      'GET /progress/m1': () => Response.json(null),
      'POST /together/rooms': startedRoom('m1'),
    });
    const { router } = await open();
    await screen.findByText('Nobody else can watch this title.');

    press(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/watch/m1'));
    expect(posted()).toEqual([{ itemId: 'm1', invite: [], positionMs: 0 }]);
  });

  it('shows Start busy while the room is being started', async () => {
    stubServer({
      ...listing(PEOPLE),
      'GET /progress/m1': () => Response.json(null),
      'POST /together/rooms': () => new Promise<Response>(() => {}),
    });
    await open();
    await screen.findByRole('checkbox', { name: 'Ana' });

    press(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start' }).getAttribute('aria-busy')).toBe('true'),
    );
  });

  it('keeps the sheet and says it could not start when the server refuses', async () => {
    stubServer({
      ...listing(PEOPLE),
      'GET /progress/m1': () => Response.json(null),
      'POST /together/rooms': () => Response.json({ error: 'room full' }, { status: 424 }),
    });
    const { router } = await open();
    await screen.findByRole('checkbox', { name: 'Ana' });

    press(screen.getByRole('button', { name: 'Start' }));

    expect(await screen.findByText("Couldn't start watching together. Try again.")).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Watch together' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/movies/m1');
  });

  it('closes when dismissed', async () => {
    stubServer(listing(PEOPLE));
    const onClose = vi.fn();
    await onTitlePage(<StartSheet item={DUNE} title="Dune" onClose={onClose} />);

    press(await screen.findByLabelText('Close'));

    expect(onClose).toHaveBeenCalled();
  });
});
