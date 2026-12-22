// @vitest-environment jsdom

import { windowWidth } from '@kromatv/ui/testing';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { episodeOf, titleServer } from '#web/features/catalog/detail/title-stage.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { announce, openedSockets } from '#web/shared/lib/events/event-socket.fixture';
import { measure } from '#web/shared/ui/page/measure.fixture';
import { visit } from './-catalog-route-stage.fixture';

const session = vi.hoisted(() => ({ signedIn: true }));

vi.mock('#web/shared/lib/connection/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#web/shared/lib/connection/api')>()),
  isAuthed: () => session.signedIn,
}));
vi.mock('@kromatv/app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/app')>()),
  WatchTogether: () => null,
}));

const { Route: Movie } = await import('./_app.movies.$id');
const { Route: Show } = await import('./_app.shows.$id');
const { Route: Discover } = await import('./_app.discover.$type.$tmdbId');

const openMovie = () => visit(Movie, '/movies/$id', '/movies/it1');
const openShow = (search = '') => visit(Show, '/shows/$id', `/shows/sh1${search}`);
const openDiscover = (address: string) =>
  visit(Discover, '/discover/$type/$tmdbId', `/discover/${address}`);

const neighbours = (count: number) =>
  Array.from({ length: count }, (_, at) => mediaItem({ id: `n${at}`, title: `Film ${at}` }));

const SEVERANCE = {
  show: {
    id: 'sh1',
    title: 'Severance',
    year: 2022,
    library: 'lib',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    seasonCount: 2,
    episodeCount: 2,
  },
  seasons: [
    { number: 1, episodes: [episodeOf(1, 1)] },
    { number: 2, episodes: [episodeOf(2, 1)] },
  ],
};

const ARRIVAL = {
  kind: 'movie',
  tmdbId: 329_865,
  localId: null,
  title: 'Arrival',
  year: 2016,
  overview: null,
  tagline: null,
  posterUrl: null,
  backdropUrl: null,
  rating: null,
  genres: [],
  runtimeMin: 116,
  seasons: [],
  cast: [],
  crew: [],
  similar: [],
  airStatus: null,
  nextAirDate: null,
  inLibrary: false,
  requestId: null,
  requestStatus: null,
  requestProgress: null,
};

const announceAll = (sockets: ReturnType<typeof openedSockets>, frame: object) =>
  act(() => {
    for (const socket of sockets) {
      announce(socket, frame);
    }
  });

beforeEach(() => {
  windowWidth(1280);
  session.signedIn = true;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the page of a film', () => {
  it('opens on the film the address names', async () => {
    titleServer({ 'GET /items/it1': mediaItem({ title: 'Dune' }) });

    await openMovie();

    expect(await screen.findByRole('heading', { name: 'Dune' })).toBeTruthy();
  });

  it('draws twelve of its neighbours at the most', async () => {
    titleServer({ 'GET /items/it1': mediaItem(), 'GET /items/it1/similar': neighbours(14) });

    windowWidth(9000);
    await openMovie();

    await screen.findAllByRole('link', { name: /^Film / });
    measure(9000);
    expect(screen.getAllByRole('link', { name: /^Film / })).toHaveLength(12);
  });

  it('takes in a correction the server announces', async () => {
    const sockets = openedSockets();
    titleServer({ 'GET /items/it1': mediaItem({ title: 'Dune (1984)' }) });
    await openMovie();
    titleServer({ 'GET /items/it1': mediaItem({ title: 'Dune' }) });

    announceAll(sockets, { type: 'item.updated', id: 'it1' });

    expect(await screen.findByRole('heading', { name: 'Dune' })).toBeTruthy();
  });
});

describe('the page of a show', () => {
  it('opens on the show the address names', async () => {
    titleServer({ 'GET /shows/sh1': SEVERANCE, 'GET /shows': [] });

    await openShow();

    expect(await screen.findByRole('heading', { name: 'Severance' })).toBeTruthy();
    expect(screen.getByText(/Part 1.1/)).toBeTruthy();
  });

  it('opens on the season the address asks for', async () => {
    titleServer({ 'GET /shows/sh1': SEVERANCE, 'GET /shows': [] });

    await openShow('?season=2');

    expect(await screen.findByText(/Part 2.1/)).toBeTruthy();
    expect(screen.queryByText(/Part 1.1/)).toBeNull();
  });

  it('takes in a correction the server announces', async () => {
    const sockets = openedSockets();
    const show = { ...SEVERANCE.show, title: 'Severence' };
    titleServer({ 'GET /shows/sh1': { ...SEVERANCE, show }, 'GET /shows': [] });
    await openShow();
    titleServer({ 'GET /shows/sh1': SEVERANCE, 'GET /shows': [] });

    announceAll(sockets, { type: 'show.updated', id: 'sh1' });

    expect(await screen.findByRole('heading', { name: 'Severance' })).toBeTruthy();
  });
});

describe('the page of a title outside the library', () => {
  it('opens on what TMDB knows of it', async () => {
    titleServer({ 'GET /discover/movie/329865': ARRIVAL });

    await openDiscover('movie/329865');

    expect(await screen.findByRole('heading', { name: 'Arrival' })).toBeTruthy();
  });

  it('goes to the page of its own a title in the library has', async () => {
    titleServer({
      'GET /discover/movie/329865': { ...ARRIVAL, localId: 'it1' },
      'GET /discover/tv/95396': { ...ARRIVAL, kind: 'show', localId: 'sh1' },
    });

    expect(await openDiscover('movie/329865')).toBe('/movies/it1');
    cleanup();
    expect(await openDiscover('tv/95396')).toBe('/shows/sh1');
  });

  it('goes to the search for a kind that is neither film nor show', async () => {
    titleServer();

    expect(await openDiscover('person/1')).toBe('/search');
  });
});

it('sends a signed-out visitor to the gate, whichever title was asked for', async () => {
  session.signedIn = false;
  const asked = titleServer();

  expect([await openMovie(), await openShow(), await openDiscover('person/1')]).toEqual([
    '/',
    '/',
    '/',
  ]);
  expect(asked.filter(({ call }) => /items|shows|discover/.test(call))).toEqual([]);
});
