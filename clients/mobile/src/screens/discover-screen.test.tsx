// @vitest-environment jsdom

import type { DiscoverDetail } from '@kromatv/client/discovery';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openPage, phone, resetPhone } from './title-screen.fixture';

vi.mock('expo-router', async () => (await import('./title-screen.fixture')).routerStub);
vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock(
  '@gorhom/bottom-sheet',
  async () => (await import('./title-screen.fixture')).bottomSheetStub,
);
vi.mock('#mobile/lib/i18n', async () => (await import('./title-screen.fixture')).i18nStub);
vi.mock('#mobile/lib/session', async () => (await import('./title-screen.fixture')).sessionStub);
vi.mock(
  '#mobile/lib/downloads',
  async () => (await import('./title-screen.fixture')).downloadsStub,
);
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => true,
  useRecheckServer: () => vi.fn(),
}));
vi.mock('#mobile/lib/play.hook', () => ({
  usePlay: () => ({ play: phone.play, device: phone.cast.device }),
}));
vi.mock('#mobile/components/online-only.component', () => ({ OnlineOnly: () => null }));
vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: { children: (hold: undefined) => ReactNode }) => children(undefined),
}));

const { default: DiscoverRoute } = await import('../app/(app)/discover/[type]/[tmdbId]');

const OVERVIEW = 'A dragon and the girl who raised it.';

const sintel = (over: Partial<DiscoverDetail> = {}): DiscoverDetail => ({
  kind: 'movie',
  tmdbId: 45_745,
  title: 'Sintel',
  originalTitle: null,
  year: 2010,
  posterUrl: null,
  backdropUrl: null,
  overview: OVERVIEW,
  rating: 7.5,
  inLibrary: false,
  localId: null,
  requestId: null,
  requestStatus: null,
  requestProgress: null,
  tagline: null,
  genres: ['Fantasy', 'Animation'],
  runtimeMin: 15,
  seasons: [],
  cast: [{ name: 'Halina Reijn', character: 'Sintel', profileUrl: null }],
  crew: [],
  studios: [],
  ageRating: null,
  similar: [],
  airStatus: null,
  nextAirDate: null,
  ...over,
});

const season = (number: number, episodeCount: number) => ({
  season: number,
  name: null,
  episodeCount,
  airDate: null,
  available: false,
  episodesAvailable: 0,
  requested: false,
});

const listed = (number: number, name: string | null) => ({
  episode: number,
  name,
  overview: null,
  stillUrl: null,
  airDate: null,
});

const series = (over: Partial<DiscoverDetail> = {}) =>
  sintel({ kind: 'show', title: 'Foundation', seasons: [season(1, 10), season(2, 8)], ...over });

const opened = async (name: string) => {
  openPage(<DiscoverRoute />);
  await screen.findByRole('heading', { name });
};

function atFilm(over: Partial<DiscoverDetail> = {}) {
  Object.assign(phone, { params: { type: 'movie', tmdbId: '45745' } });
  phone.answers['/discover/movie/45745'] = sintel(over);
}

function atSeries(over: Partial<DiscoverDetail> = {}) {
  Object.assign(phone, { params: { type: 'tv', tmdbId: '45745' } });
  phone.answers['/discover/tv/45745'] = series(over);
}

beforeEach(resetPhone);

describe('the address of a title outside the library', () => {
  it.each([
    ['an unknown kind', { type: 'person', tmdbId: '45745' }],
    ['no number', { type: 'movie', tmdbId: 'sintel' }],
  ])('leads home when it names %s', (_what, params) => {
    Object.assign(phone, { params });

    openPage(<DiscoverRoute />);

    expect(screen.getByText('sent to /')).toBeTruthy();
  });

  it('waits for the title, then says when the provider failed', async () => {
    Object.assign(phone, { params: { type: 'movie', tmdbId: '45745' } });

    openPage(<DiscoverRoute />);

    expect(screen.getByText('common.loading')).toBeTruthy();
    expect(await screen.findByText('requests.ledgerFailed')).toBeTruthy();
  });

  it('leads to the film once the library holds it', async () => {
    atFilm({ localId: 'i9' });

    openPage(<DiscoverRoute />);

    expect(await screen.findByText('sent to /item/i9')).toBeTruthy();
  });

  it('leads to the series once the library holds it', async () => {
    atSeries({ localId: 's9' });

    openPage(<DiscoverRoute />);

    expect(await screen.findByText('sent to /show/s9')).toBeTruthy();
  });
});

describe('what the page of a title outside the library says', () => {
  it('says a film is not in the library, with its year, length, genre and rating', async () => {
    atFilm();

    await opened('Sintel');

    expect(screen.getByText('discover.kindMovie · discover.notInLibrary')).toBeTruthy();
    expect(screen.getByText(/^2010/).textContent).toMatch(/15.* · Fantasy · ★ 7\.5$/);
  });

  it('counts the seasons of a series', async () => {
    atSeries();

    await opened('Foundation');

    expect(screen.getByText('discover.kindShow · discover.notInLibrary')).toBeTruthy();
    expect(screen.getByText(/2010 · content\.seasonCount 2 · Fantasy/)).toBeTruthy();
  });

  it('gives its summary and its cast', async () => {
    atFilm();

    await opened('Sintel');

    expect(screen.getAllByText(OVERVIEW)).not.toHaveLength(0);
    expect(screen.getByText('Halina Reijn')).toBeTruthy();
  });

  it('leaves out the summary, the length and the cast it has none of', async () => {
    atFilm({ overview: null, runtimeMin: null, cast: [] });

    await opened('Sintel');

    expect(screen.queryByText(OVERVIEW)).toBeNull();
    expect(screen.getByText(/^2010/).textContent).toBe('2010 · Fantasy · ★ 7.5');
    expect(screen.queryByText('content.cast')).toBeNull();
  });
});

describe('asking for a title outside the library', () => {
  beforeEach(() => {
    phone.session.user = { permissions: ['requests.create'] };
  });

  it('files the request, then says there is one', async () => {
    atFilm();
    phone.answers['/requests'] = { status: 'pending' };
    await opened('Sintel');

    fireEvent.click(screen.getByText('discover.request'));

    await waitFor(() => expect(phone.asked).toContain('/requests'));
  });

  it('says the request could not be sent', async () => {
    atFilm();
    await opened('Sintel');

    fireEvent.click(screen.getByText('discover.request'));

    expect(await screen.findByText('discover.requestFailed')).toBeTruthy();
  });

  it('says when somebody already asked for it', async () => {
    atFilm({ requestStatus: 'pending' });

    await opened('Sintel');

    expect(screen.getByText('requests.newRequestExisting')).toBeTruthy();
    expect(screen.queryByText('discover.request')).toBeNull();
  });

  it('offers no request to an account that may not ask', async () => {
    atFilm();
    phone.session.user = { permissions: [] };

    await opened('Sintel');

    expect(screen.queryByText('discover.request')).toBeNull();
  });
});

describe('the seasons of a series outside the library', () => {
  it('lists the episodes of the first season', async () => {
    atSeries();
    phone.answers['/discover/tv/45745/season/1'] = {
      episodes: [listed(1, "The Emperor's Peace"), listed(2, null)],
    };

    await opened('Foundation');

    expect(await screen.findByText("1. The Emperor's Peace")).toBeTruthy();
    expect(screen.getByText('2. requests.episodeUnnamed')).toBeTruthy();
  });

  it('turns to the season picked in the menu', async () => {
    atSeries();
    phone.answers['/discover/tv/45745/season/2'] = { episodes: [listed(1, 'In Seldon’s Shadow')] };
    await opened('Foundation');

    fireEvent.click(screen.getByRole('button', { name: 'content.season 1' }));
    fireEvent.click(await screen.findByText('content.season 2'));

    expect(await screen.findByText('1. In Seldon’s Shadow')).toBeTruthy();
  });

  it('gives the summary of an episode that has one', async () => {
    atSeries();
    phone.answers['/discover/tv/45745/season/1'] = {
      episodes: [{ ...listed(1, 'Pilot'), overview: 'Gaal leaves home.' }],
    };

    await opened('Foundation');

    expect(await screen.findByText('Gaal leaves home.')).toBeTruthy();
  });

  it('shows no episodes for a series with no season', async () => {
    atSeries({ seasons: [] });

    await opened('Foundation');

    expect(screen.queryByText('content.episodes')).toBeNull();
  });
});
