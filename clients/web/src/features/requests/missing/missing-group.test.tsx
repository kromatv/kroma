// @vitest-environment jsdom
import { type CalendarEntry, RequestId } from '@kromatv/client/requests';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { missingEntry, missingFilm } from '../requests.fixture';
import { pendingReply, pressWhenShown, serve, showPage } from '../requests-stage.fixture';
import { MissingList } from './missing-list.component';

const MANAGER = ['library.manage', 'requests.manage'];

const STARTED = { started: true };

const requested = (over: Partial<CalendarEntry> = {}) =>
  missingEntry({ requestId: RequestId.parse('r1'), tmdbId: 7, title: 'Silo', ...over });

const season = (count: number) =>
  Array.from({ length: count }, (_, at) => missingEntry({ episode: at + 1 }));

const missing = (entries: CalendarEntry[]) => ({ 'GET /api/requests/missing': entries });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a missing title', () => {
  it('names each of its episodes, with its date when it has one', async () => {
    serve(
      missing([
        missingEntry({ episode: 1, episodeTitle: 'Winter Is Coming', airDate: '2011-04-17' }),
        missingEntry({ episode: 2 }),
      ]),
    );
    await showPage(<MissingList />);

    const [first, second] = await screen.findAllByRole('listitem');

    expect(first?.textContent).toBe('S01E01Winter Is ComingApr 17, 2011');
    expect(second?.textContent).toBe('S01E02Unknown date');
  });

  it('opens on the page that describes it', async () => {
    serve(missing([missingEntry(), missingFilm()]));
    await showPage(<MissingList />);

    const show = await screen.findByRole('link', { name: 'Le Trône de fer · 1 missing' });
    const film = screen.getByRole('link', { name: 'Dune · Movie missing' });

    expect(show.getAttribute('href')).toBe('/discover/tv/1399');
    expect(film.getAttribute('href')).toBe('/discover/movie/693134');
  });

  it('says when a film came out, and lists no episode for it', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 14, 12) });
    serve(missing([missingFilm({ airDate: '2027-01-14' })]));
    await showPage(<MissingList />);

    expect(await screen.findByText('2024 · Today')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('says only its year when nobody knows when it came out', async () => {
    serve(missing([missingFilm(), missingEntry({ year: null })]));
    await showPage(<MissingList />);

    expect(await screen.findByText('2024')).toBeTruthy();
    expect(screen.queryByText(/·/)).toBeNull();
  });

  it('leads a library manager to its monitoring once it is followed', async () => {
    serve(missing([requested(), missingEntry()]));
    await showPage(<MissingList />, MANAGER);

    const [monitoring, ...others] = await screen.findAllByRole('link', {
      name: 'Manage monitoring',
    });

    expect(monitoring?.getAttribute('href')).toBe('/admin/monitoring/show/7');
    expect(others).toEqual([]);
  });
});

describe('a long season', () => {
  it('folds past twelve episodes, down to ten', async () => {
    serve(missing(season(13)));
    await showPage(<MissingList />);

    expect(await screen.findAllByRole('checkbox', { name: /S01E/ })).toHaveLength(10);

    await pressWhenShown('Show 3 more');

    expect(screen.getAllByRole('checkbox', { name: /S01E/ })).toHaveLength(13);

    await pressWhenShown('Show less');

    expect(screen.getAllByRole('checkbox', { name: /S01E/ })).toHaveLength(10);
  });

  it('is shown whole at twelve', async () => {
    serve(missing(season(12)));
    await showPage(<MissingList />);

    expect(await screen.findAllByRole('checkbox', { name: /S01E/ })).toHaveLength(12);
    expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull();
  });
});

describe('acting on a missing title', () => {
  it.each([
    {
      who: 'a member',
      permissions: [],
      entry: missingEntry(),
      group: 'Request these episodes',
      unit: 'Request Le Trône de fer · S01E02',
    },
    {
      who: 'a library manager',
      permissions: MANAGER,
      entry: missingEntry(),
      group: 'Follow these episodes',
      unit: 'Follow Le Trône de fer · S01E02',
    },
    {
      who: 'a library manager, once it is followed',
      permissions: MANAGER,
      entry: requested(),
      group: 'Search',
      unit: 'Search Silo · S01E02',
    },
  ])('offers $who what they may do', async ({ permissions, entry, group, unit }) => {
    serve(missing([entry]));
    await showPage(<MissingList />, permissions);

    expect(await screen.findByRole('button', { name: group })).toBeTruthy();
    expect(screen.getByRole('button', { name: unit })).toBeTruthy();
  });

  it('marks the title and its episode started once the server has begun', async () => {
    const search = pendingReply();
    const asked = serve({
      ...missing([requested(), requested({ episode: 3 })]),
      'POST /api/monitoring/show/7/search': search.promise,
    });
    await showPage(<MissingList />, ['library.manage']);

    await pressWhenShown('Search');

    expect(screen.getByRole('button', { name: 'Search' }).getAttribute('aria-busy')).toBe('true');
    expect(asked).toHaveBeenCalledWith('POST /api/monitoring/show/7/search', {
      units: [
        { season: 1, episode: 2 },
        { season: 1, episode: 3 },
      ],
    });

    search.answer(STARTED);

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Search started' })).toHaveLength(3),
    );
  });

  it('starts one episode alone, and leaves the title to be searched', async () => {
    serve({
      ...missing([requested(), requested({ episode: 3 })]),
      'POST /api/monitoring/show/7/search': STARTED,
    });
    await showPage(<MissingList />, ['library.manage']);

    await pressWhenShown('Search Silo · S01E03');

    const [, second] = await screen.findAllByRole('listitem');
    expect(
      within(second ?? document.body).getByRole('button', { name: 'Search started' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy();
  });

  it('holds an episode while the server is asked for it', async () => {
    serve({
      ...missing([requested()]),
      'POST /api/monitoring/show/7/search': pendingReply().promise,
    });
    await showPage(<MissingList />, ['library.manage']);

    await pressWhenShown('Search Silo · S01E02');

    const held = screen.getByRole('button', { name: 'Search Silo · S01E02' });
    expect(held.getAttribute('aria-disabled')).toBe('true');
  });

  it('offers nothing to pick or press to a member who may not act', async () => {
    serve(missing([requested()]));
    await showPage(<MissingList />);

    expect(await screen.findByText('S01E02')).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
