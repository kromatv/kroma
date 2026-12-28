import { FlagsProvider } from '@kromatv/core/react';
import type { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  NO_ROOMS,
  onTitlePage,
  PEOPLE,
  press,
  stubServer,
} from '#app/features/together/start-flow.fixture';
import { WatchTogether } from '#app/features/together/watch-together.component';
import { film } from '#app/shared/catalog/film.fixture';

const open = () => onTitlePage(<WatchTogether item={film('m1', 'Dune')} title="Dune" />);

const roomsAnswered = (cache: QueryClient, status: 'success' | 'error') =>
  waitFor(() =>
    expect(
      cache
        .getQueryCache()
        .getAll()
        .map(({ state }) => state.status),
    ).toEqual([status]),
  );

describe('the Watch together button', () => {
  it('shows on a server that holds rooms', async () => {
    stubServer({ 'GET /together/rooms': NO_ROOMS });

    open();

    expect(await screen.findByRole('button', { name: 'Watch together' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows while the rooms are read', async () => {
    stubServer({ 'GET /together/rooms': () => new Promise<Response>(() => {}) });

    const { cache } = open();
    await waitFor(() => expect(cache.isFetching()).toBe(1));

    expect(screen.getByRole('button', { name: 'Watch together' })).toBeTruthy();
  });

  it('is absent from a title with nothing to play', async () => {
    stubServer({ 'GET /together/rooms': NO_ROOMS });

    const { cache } = onTitlePage(<WatchTogether item={null} title="Dune" />);
    await roomsAnswered(cache, 'success');

    expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull();
  });

  it('is absent for an account without the feature, and asks for no rooms', () => {
    stubServer({ 'GET /together/rooms': NO_ROOMS });

    const { cache } = onTitlePage(
      <FlagsProvider value={{ watchTogether: false }}>
        <WatchTogether item={film('m1', 'Dune')} title="Dune" />
      </FlagsProvider>,
    );

    expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull();
    expect(cache.isFetching()).toBe(0);
  });

  it('is absent on a server that answers the rooms with a 404', async () => {
    stubServer({});

    const { cache } = open();
    await roomsAnswered(cache, 'error');

    expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull();
  });

  it('stays when the rooms cannot be read for another reason', async () => {
    stubServer({ 'GET /together/rooms': () => Response.json({ error: 'down' }, { status: 500 }) });

    const { cache } = open();
    await roomsAnswered(cache, 'error');

    expect(screen.getByRole('button', { name: 'Watch together' })).toBeTruthy();
  });

  it('opens the sheet of people for the title', async () => {
    stubServer({
      'GET /together/rooms': NO_ROOMS,
      'GET /together/people': () => Response.json(PEOPLE),
    });
    open();

    press(await screen.findByRole('button', { name: 'Watch together' }));

    expect(await screen.findByRole('checkbox', { name: 'Ana' })).toBeTruthy();
  });

  it('puts the sheet away when it is dismissed', async () => {
    stubServer({
      'GET /together/rooms': NO_ROOMS,
      'GET /together/people': () => Response.json(PEOPLE),
    });
    open();
    press(await screen.findByRole('button', { name: 'Watch together' }));

    press(await screen.findByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
