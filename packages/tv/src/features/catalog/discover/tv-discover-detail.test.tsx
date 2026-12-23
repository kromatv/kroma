// @vitest-environment jsdom

import { DiscoverDetail, DiscoverEntry } from '@kromatv/client/discovery';
import { type MediaRequest, RequestId } from '@kromatv/client/requests';
import type { Trailer, TrailerList } from '@kromatv/client/trailers';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  catalogClient,
  focused,
  openCatalog,
  pick,
  remote,
} from '#tv/features/catalog/catalog-stage.fixture';
import { TvDiscoverDetail } from '#tv/features/catalog/discover/tv-discover-detail.component';

const viewer = vi.hoisted((): { permissions: string[]; toast: ReturnType<typeof vi.fn> } => ({
  permissions: [],
  toast: vi.fn(),
}));

vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: { permissions: viewer.permissions } }),
}));
vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  toast: viewer.toast,
}));

const SINTEL = DiscoverEntry.parse({
  kind: 'movie',
  tmdbId: 45_745,
  title: 'Sintel',
  year: 2010,
  posterUrl: null,
  backdropUrl: null,
  overview: 'A girl looks for her dragon.',
  rating: 7.5,
  inLibrary: false,
  localId: null,
  requestId: null,
  requestStatus: null,
  requestProgress: null,
});

const FICHE = DiscoverDetail.parse({
  ...SINTEL,
  tagline: null,
  genres: ['Fantasy'],
  runtimeMin: 15,
  seasons: [],
  cast: [{ name: 'Halina Reijn', character: 'The dragon hunter', profileUrl: null }],
  crew: [],
  similar: [],
  airStatus: null,
  nextAirDate: null,
});

const TRAILER: Trailer = {
  video: 'eRsGyueVLvQ',
  name: 'Sintel',
  language: 'en',
  version: 'original',
  kind: 'trailer',
  official: true,
  publishedAt: null,
};

const season = (number: number) => ({
  season: number,
  name: null,
  episodeCount: 8,
  airDate: null,
  available: false,
  episodesAvailable: 0,
  requested: false,
});

const FILED: MediaRequest = {
  id: RequestId.parse('r1'),
  kind: 'movie',
  tmdbId: SINTEL.tmdbId,
  title: 'Sintel',
  year: 2010,
  posterUrl: null,
  status: 'pending',
  seasons: null,
  episodes: null,
  requestedBy: null,
  requestedByName: null,
  reviewedBy: null,
  note: null,
  createdAt: 0,
  updatedAt: 0,
  progress: null,
  airStatus: null,
  nextAirDate: null,
};

interface Answers {
  entry?: DiscoverEntry;
  detail?: () => Promise<DiscoverDetail>;
  trailers?: () => Promise<TrailerList>;
  create?: () => Promise<MediaRequest>;
}

function open({
  entry = SINTEL,
  detail = async () => FICHE,
  trailers = async () => ({ playable: false, trailers: [] }),
  create = async () => FILED,
}: Answers = {}) {
  const client = catalogClient({
    discovery: { detail },
    requests: { create },
    trailers: { list: trailers },
  });
  return openCatalog({ screens: { discover: TvDiscoverDetail }, client }, (nav) =>
    nav.go('discover', { entry }),
  );
}

beforeEach(() => {
  sessionStorage.clear();
  viewer.permissions = ['requests.create'];
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the page of a title this server has not got', () => {
  it('says what it is, how long and in which genre', async () => {
    await open();

    expect(screen.getByText('Sintel')).toBeTruthy();
    expect(screen.getByText('Movie · Not in the library')).toBeTruthy();
    expect(screen.getByText('2010 · 15min · Fantasy')).toBeTruthy();
    expect(screen.getByText('A girl looks for her dragon.')).toBeTruthy();
    expect(screen.getByText('Halina Reijn')).toBeTruthy();
  });

  it('gives a series its number of seasons', async () => {
    const entry = { ...SINTEL, kind: 'show' as const };
    await open({
      entry,
      detail: async () => ({ ...FICHE, ...entry, seasons: [season(1), season(2)] }),
    });

    expect(screen.getByText('2010 · 2 seasons · Fantasy')).toBeTruthy();
  });

  it('starts on the request button and leaves on Back', async () => {
    await open();
    const first = focused();

    await remote('Escape');

    expect(first).toBe('Request');
    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('asks for the title once', async () => {
    const create = vi.fn(async () => FILED);
    await open({ create });

    await pick('Request');

    expect(create).toHaveBeenCalledWith({ kind: 'movie', tmdbId: 45_745, seasons: null });
    expect(screen.queryByRole('button', { name: 'Request' })).toBeNull();
  });

  it('says so when the server refuses the request', async () => {
    await open({ create: () => Promise.reject(new Error('offline')) });

    await pick('Request');

    expect(viewer.toast).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Request' })).toBeTruthy();
  });

  it('offers no request to a viewer who may not make one', async () => {
    viewer.permissions = [];

    await open();

    expect(screen.queryByRole('button', { name: 'Request' })).toBeNull();
  });

  it('starts on the trailer for a viewer who may not make a request', async () => {
    viewer.permissions = [];

    await open({ trailers: async () => ({ playable: true, trailers: [TRAILER] }) });

    expect(focused()).toBe('Trailer (original)');
  });

  it('leaves out what nobody knows of the title', async () => {
    const entry = { ...SINTEL, year: null };

    await open({ entry, detail: async () => ({ ...FICHE, runtimeMin: null }) });

    expect(screen.getByText('Fantasy')).toBeTruthy();
  });

  it('keeps what the search said when the details cannot be read', async () => {
    await open({ detail: () => Promise.reject(new Error('offline')) });

    expect(screen.getByText('2010')).toBeTruthy();
    expect(screen.getByText('A girl looks for her dragon.')).toBeTruthy();
    expect(screen.queryByText('Halina Reijn')).toBeNull();
    expect(screen.getByText("Could not load the title's catalogue")).toBeTruthy();
  });
});
