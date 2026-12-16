// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import type { LibraryTitle } from '@kromatv/client/monitoring';
import type { CalendarEntry } from '@kromatv/client/requests';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminTarget } from '#admin/shared/platform/admin-platform';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { LibraryHubScreen } from '#admin/app/library-hub.component';
import type { LibrarySearch } from '#admin/app/library-search';
import { mediaRequest, ONE_PENDING } from '#admin/shared/titles/requests.fixture';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const inputHost = createInputTestHost();

const ADMIN = User.parse({
  id: 'u0',
  email: 'owner@example.test',
  username: 'maxime',
  permissions: ['library.manage', 'requests.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

const DUNE: LibraryTitle = {
  kind: 'movie',
  tmdbId: 438631,
  localId: 'm-1',
  title: 'Dune',
  year: 2021,
  posterUrl: null,
  addedAt: '2026-11-01T10:00:00Z',
  onDisk: 1,
  seasonCount: 0,
  sizeBytes: 8_000_000_000,
  monitored: true,
  monitoredUnits: 1,
  available: 1,
  missing: 0,
  grabbed: 0,
  airStatus: 'Released',
  nextAirDate: null,
};

const SHOGUN: LibraryTitle = {
  ...DUNE,
  kind: 'show',
  tmdbId: 126308,
  localId: 's-1',
  title: 'Shogun',
  year: 2024,
  seasonCount: 1,
  onDisk: 7,
  monitoredUnits: 10,
  available: 7,
  missing: 3,
  airStatus: 'Returning Series',
};

const UNFOLLOWED: LibraryTitle = {
  ...DUNE,
  tmdbId: 329865,
  localId: 'm-2',
  title: 'Arrival',
  onDisk: 0,
  monitored: false,
  monitoredUnits: 0,
  available: 0,
};

function airing(fields: Partial<CalendarEntry>): CalendarEntry {
  return {
    requestId: null,
    tmdbId: 126308,
    kind: 'show',
    title: 'Shogun',
    year: 2024,
    posterUrl: null,
    season: 2,
    episode: 1,
    episodeTitle: null,
    airDate: null,
    status: 'pending',
    ...fields,
  };
}

function twoDigits(part: number): string {
  return String(part).padStart(2, '0');
}

function inDays(days: number): string {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return `${day.getFullYear()}-${twoDigits(day.getMonth() + 1)}-${twoDigits(day.getDate())}`;
}

interface Hub {
  search?: LibrarySearch;
  titles?: LibraryTitle[];
  calendar?: CalendarEntry[];
}

function hub({ search, titles = [DUNE, SHOGUN], calendar = [] }: Hub = {}) {
  const opened: AdminTarget[] = [];
  const searched: LibrarySearch[] = [];
  const client = answeringClient({
    'GET /monitoring/library': titles,
    'GET /requests': { requests: [mediaRequest({})], counts: ONE_PENDING },
    'GET /requests/calendar': calendar,
  });
  const shell = search ? { search, onSearch: (next: LibrarySearch) => searched.push(next) } : {};
  inputHost.render(
    <ConsoleStage client={client} user={ADMIN} opened={opened}>
      <LibraryHubScreen {...shell} />
    </ConsoleStage>,
  );
  return { opened, searched };
}

function press(element: Element) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

describe('the library page', () => {
  it('lists every title the library holds', async () => {
    windowWidth(1200);
    hub();

    expect(await screen.findByText('Dune')).toBeTruthy();
    expect(screen.getByText('Shogun')).toBeTruthy();
  });

  it('shows only the titles of the view the shell names', async () => {
    windowWidth(1200);
    hub({ search: { tab: 'titles', view: 'missing' } });

    expect(await screen.findByText('Shogun')).toBeTruthy();
    expect(screen.queryByText('Dune')).toBeNull();
  });

  it('tells the shell the tab a press picks, keeping the view', async () => {
    windowWidth(1200);
    const { searched } = hub({ search: { tab: 'titles', view: 'missing' } });
    await screen.findByText('Shogun');

    press(screen.getByRole('radio', { name: 'Requests' }));

    expect(searched).toEqual([{ tab: 'requests', view: 'missing' }]);
  });

  it('opens a request from its row', async () => {
    windowWidth(1200);
    const { opened } = hub({ search: { tab: 'requests', view: 'all' } });

    press(await screen.findByText('Dune: Part Two'));

    await waitFor(() =>
      expect(opened).toEqual([{ to: '/admin/requests/$id', params: { id: 'r-1' } }]),
    );
  });
});

describe('the titles of the library', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('says what the library holds of a title nothing follows', async () => {
    hub({
      titles: [
        UNFOLLOWED,
        { ...UNFOLLOWED, localId: 'm-3', tmdbId: 1, title: 'Heat', onDisk: 1 },
        { ...SHOGUN, monitored: false, monitoredUnits: 0, onDisk: 9 },
      ],
    });

    expect(await screen.findByText('9 on disk')).toBeTruthy();
    expect(screen.getByText('Not monitored')).toBeTruthy();
    expect(screen.getByText('Available')).toBeTruthy();
  });

  it('says so when the library holds nothing', async () => {
    hub({ titles: [] });

    expect(await screen.findByText('The library is empty.')).toBeTruthy();
  });

  it('says so when no title fits the view', async () => {
    hub({ search: { tab: 'titles', view: 'unmonitored' } });

    expect(await screen.findByText('No title matches.')).toBeTruthy();
  });
});

describe('what is due to land', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('lists the dated episodes and films, saying what is already secured', async () => {
    const film = { kind: 'movie', tmdbId: 1, title: 'Dune: Part Three', year: null } as const;
    hub({
      search: { tab: 'upcoming', view: 'all' },
      calendar: [
        airing({ airDate: inDays(3), status: 'grabbed' }),
        airing({ ...film, season: null, episode: null, airDate: inDays(60) }),
        airing({ title: 'Severance' }),
      ],
    });

    expect(await screen.findByText('Dune: Part Three')).toBeTruthy();
    expect(screen.getByText('2024 · S02E01')).toBeTruthy();
    expect(screen.getByText('grabbed')).toBeTruthy();
    expect(screen.getByText('Movie')).toBeTruthy();
    expect(screen.queryByText('Severance')).toBeNull();
  });

  it('dates each row on an engine with no relative-time formatter, as on a phone', async () => {
    vi.stubGlobal('Intl', { DateTimeFormat: Intl.DateTimeFormat, NumberFormat: Intl.NumberFormat });
    hub({ search: { tab: 'upcoming', view: 'all' }, calendar: [airing({ airDate: inDays(3) })] });

    expect(await screen.findByText('Shogun')).toBeTruthy();
    expect(screen.queryByText('In 3 days')).toBeNull();
  });

  it('links each row to the title it names', async () => {
    hub({ search: { tab: 'upcoming', view: 'all' }, calendar: [airing({ airDate: inDays(3) })] });

    const row = await screen.findByRole('link', { name: 'Shogun · S02E01' });

    expect(row.getAttribute('href')).toBe('/discover/tv/126308');
  });
});

describe('the library page on a phone', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('keeps its few tabs in one row', async () => {
    windowWidth(390);
    hub();
    await screen.findByText('Dune');

    press(screen.getByRole('radio', { name: 'Upcoming' }));

    expect(await screen.findByText('Nothing on the horizon')).toBeTruthy();
  });

  it('keeps the views behind the filter button, on one line with the search', async () => {
    windowWidth(390);
    hub();
    await screen.findByText('Dune');

    expect(screen.queryByRole('combobox', { name: /^Followed/ })).toBeNull();
    press(screen.getByRole('button', { name: 'Filters' }));
    press(await screen.findByRole('combobox', { name: /^Followed/ }));
    press(screen.getByRole('option', { name: 'With gaps' }));

    await waitFor(() => expect(screen.queryByText('Dune')).toBeNull());
    expect(screen.getByText('Shogun')).toBeTruthy();
  });

  it('keeps adding titles one press away and selecting in the more menu', async () => {
    windowWidth(390);
    hub();
    await screen.findByText('Dune');

    expect(screen.getByRole('button', { name: 'Monitor titles' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
    expect(screen.getByRole('button', { name: 'More actions' })).toBeTruthy();
  });
});
