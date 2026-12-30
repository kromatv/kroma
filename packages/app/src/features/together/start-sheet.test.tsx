import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  onTitlePage,
  PEOPLE,
  press,
  startedRoom,
  stubServer,
} from '#app/features/together/start-flow.fixture';
import { StartSheet } from '#app/features/together/start-sheet.component';
import { film } from '#app/shared/catalog/film.fixture';

const DUNE = film('m1', 'Dune', { durationMs: 9_000_000 });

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

const search = (name: string) =>
  fireEvent.change(screen.getByLabelText('Find a person'), { target: { value: name } });

const open = () => onTitlePage(<StartSheet item={DUNE} title="Dune" onClose={() => {}} />);

describe('the sheet that starts watching together', () => {
  it('is titled Watch together, with the title under it', async () => {
    stubServer(listing(PEOPLE));

    open();

    expect(await screen.findByRole('dialog', { name: 'Watch together' })).toBeTruthy();
    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('lists everyone who may watch the title, nobody picked', async () => {
    stubServer(listing(PEOPLE));

    open();

    expect(await screen.findByRole('checkbox', { name: 'Ana' })).toBeTruthy();
    expect(row('Ana').getAttribute('aria-checked')).toBe('false');
    expect(row('Ben').getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByText('Nobody else can watch this title.')).toBeNull();
  });

  it('lists the one person who may watch the title', async () => {
    stubServer(listing(crowd(1)));

    open();

    expect(await screen.findByRole('checkbox', { name: 'Person 0' })).toBeTruthy();
  });

  it('picks a person when their row is pressed, and lets them go on a second press', async () => {
    stubServer(listing(PEOPLE));
    open();
    press(await screen.findByRole('checkbox', { name: 'Ana' }));
    const picked = row('Ana').getAttribute('aria-checked');

    press(row('Ana'));

    expect(picked).toBe('true');
    expect(row('Ana').getAttribute('aria-checked')).toBe('false');
  });

  it('says which episode will play', async () => {
    stubServer(listing(PEOPLE));
    const episode = film('e1', 'Haikyu!!', { season: 1, episode: 4, episodeTitle: 'The view' });

    onTitlePage(<StartSheet item={episode} title="Haikyu!!" onClose={() => {}} />);

    expect(await screen.findByText('S01E04 · The view')).toBeTruthy();
  });

  it('says how many people will be invited as they are picked', async () => {
    stubServer(listing(PEOPLE));
    open();
    await screen.findByText('Invite up to 7 people.');

    press(row('Ana'));
    press(row('Ben'));

    expect(screen.getByText('2 people will be invited.')).toBeTruthy();
  });

  it('asks for the people again when they could not be loaded', async () => {
    const people = vi
      .fn(() => Response.json(PEOPLE))
      .mockReturnValueOnce(Response.json({ error: 'down' }, { status: 500 }));
    stubServer({ 'GET /together/people': people });
    open();
    await screen.findByText("Couldn't load the people you can invite.");

    press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('checkbox', { name: 'Ana' })).toBeTruthy();
  });

  it('says neither that nobody can watch nor how many may be invited while the people load', async () => {
    stubServer({ 'GET /together/people': () => new Promise<Response>(() => {}) });

    open();

    expect(await screen.findByRole('button', { name: 'Start' })).toBeTruthy();
    expect(screen.queryByText('Nobody else can watch this title.')).toBeNull();
    expect(screen.queryByText('Invite up to 7 people.')).toBeNull();
  });

  it('finds a person by name in a long list, and keeps who was picked before', async () => {
    const posted = stubServer({
      ...listing(crowd(17)),
      'GET /progress/m1': () => Response.json(null),
      'POST /together/rooms': startedRoom('m1'),
    });
    open();
    press(await screen.findByRole('checkbox', { name: 'Person 3' }));

    search('person 16');
    press(row('Person 16'));
    press(screen.getByRole('button', { name: 'Start' }));

    expect(screen.queryByRole('checkbox', { name: 'Person 3' })).toBeNull();
    await waitFor(() =>
      expect(posted()).toEqual([{ itemId: 'm1', invite: ['u-3', 'u-16'], positionMs: 0 }]),
    );
  });

  it('says that nobody has the name searched', async () => {
    stubServer(listing(crowd(17)));
    open();
    await screen.findByRole('checkbox', { name: 'Person 3' });

    search('zzz');

    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    expect(screen.getByText('No results')).toBeTruthy();
  });

  it('offers no search over a list read at a glance', async () => {
    stubServer(listing(crowd(16)));

    open();

    expect(await screen.findByRole('checkbox', { name: 'Person 15' })).toBeTruthy();
    expect(screen.queryByLabelText('Find a person')).toBeNull();
  });

  it('says nobody else can watch when the list is empty', async () => {
    stubServer(listing([]));

    open();

    expect(await screen.findByText('Nobody else can watch this title.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'People to invite' })).toBeNull();
  });

  it('closes the other rows and says it is full once seven people are picked', async () => {
    stubServer(listing(crowd(8)));
    open();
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
    open();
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
    const { watched } = open();
    press(await screen.findByRole('checkbox', { name: 'Ben' }));

    press(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() => expect(watched).toHaveBeenCalledOnce());
    expect(watched.mock.calls[0]?.[0]).toMatchObject({ id: 'room-1', itemId: 'm1' });
    expect(posted()).toEqual([{ itemId: 'm1', invite: ['u-ben'], positionMs: 61_000 }]);
  });

  it('starts from the beginning when the title has no position to resume', async () => {
    const posted = stubServer({
      ...listing([]),
      'GET /progress/m1': () => Response.json(null),
      'POST /together/rooms': startedRoom('m1'),
    });
    const { watched } = open();
    await screen.findByText('Nobody else can watch this title.');

    press(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() => expect(watched).toHaveBeenCalledOnce());
    expect(watched.mock.calls[0]?.[0]).toMatchObject({ itemId: 'm1' });
    expect(posted()).toEqual([{ itemId: 'm1', invite: [], positionMs: 0 }]);
  });

  it('shows Start busy while the room is being started', async () => {
    stubServer({
      ...listing(PEOPLE),
      'GET /progress/m1': () => Response.json(null),
      'POST /together/rooms': () => new Promise<Response>(() => {}),
    });
    open();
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
    const { watched } = open();
    await screen.findByRole('checkbox', { name: 'Ana' });

    press(screen.getByRole('button', { name: 'Start' }));

    expect(await screen.findByText("Couldn't start watching together. Try again.")).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Watch together' })).toBeTruthy();
    expect(watched).not.toHaveBeenCalled();
  });

  it('closes when dismissed', async () => {
    stubServer(listing(PEOPLE));
    const onClose = vi.fn();
    onTitlePage(<StartSheet item={DUNE} title="Dune" onClose={onClose} />);

    press(await screen.findByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalled();
  });
});
