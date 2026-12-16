// @vitest-environment jsdom

import { MediaCard, Metadata, Show } from '@kromatv/client/media';
import type { TitleRef } from '@kromatv/client/monitoring';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { MonitorTitlesDialog } from '#admin/features/monitoring/monitoring-add-dialog.component';
import { discovered, discoverEntry } from '#admin/shared/titles/requests.fixture';

afterEach(cleanup);

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };

const ADDED = '2026-01-01T00:00:00Z';

function tmdb(tmdbId: number) {
  return Metadata.parse({
    provider: 'tmdb',
    tmdbId,
    title: null,
    overview: null,
    genres: [],
    tmdbUrl: '',
  });
}

function film(title: string, tmdbId: number): MediaCard {
  return MediaCard.parse({
    id: `m-${tmdbId}`,
    title,
    kind: 'movie',
    year: 2021,
    durationMs: null,
    video: null,
    library: 'lib',
    addedAt: ADDED,
    metadata: tmdb(tmdbId),
  });
}

const SHOGUN = Show.parse({
  id: 's-1',
  title: 'Shogun',
  year: 2024,
  library: 'lib',
  video: null,
  addedAt: ADDED,
  metadata: tmdb(126308),
  seasonCount: 1,
  episodeCount: 10,
});

interface Opening {
  movies?: MediaCard[];
  monitored?: TitleRef[];
  answers?: Readonly<Record<string, unknown>>;
}

function adding({ movies = [film('Dune', 438631)], monitored = [], answers = {} }: Opening = {}) {
  const done: string[] = [];
  const client = answeringClient({ '/movies': movies, '/shows': [SHOGUN], ...answers });
  inputHost.render(
    <ConsoleStage client={client}>
      <KitProvider config={KEYBOARD}>
        <MonitorTitlesDialog
          open
          monitored={monitored}
          onClose={() => undefined}
          onDone={(message) => done.push(message)}
        />
      </KitProvider>
    </ConsoleStage>,
  );
  return done;
}

function press(element: Element) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

function typeIn(placeholder: string, value: string) {
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
}

async function searchOutside(needle: string) {
  press(await screen.findByRole('radio', { name: 'Outside the library' }));
  typeIn('Search a movie or a show...', needle);
}

async function pickDune() {
  press(await screen.findByRole('checkbox', { name: 'Dune' }));
}

describe('following titles of the library', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('offers every title nothing follows yet', async () => {
    adding();

    expect(await screen.findByRole('checkbox', { name: 'Dune' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Shogun' })).toBeTruthy();
  });

  it('leaves out a title already followed', async () => {
    adding({ monitored: [{ kind: 'movie', tmdbId: 438631 }] });

    expect(await screen.findByRole('checkbox', { name: 'Shogun' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Dune' })).toBeNull();
  });

  it('says so when everything is already followed', async () => {
    adding({
      monitored: [
        { kind: 'movie', tmdbId: 438631 },
        { kind: 'show', tmdbId: 126308 },
      ],
    });

    expect(await screen.findByText('Everything is already monitored')).toBeTruthy();
  });

  it('says so when no title matches the filter', async () => {
    adding();
    await pickDune();

    typeIn('Movie or show title...', 'zz');

    expect(await screen.findByText('No title matches.')).toBeTruthy();
  });

  it('says how many titles the list leaves out', async () => {
    adding({ movies: Array.from({ length: 152 }, (_, at) => film(`Film ${at}`, at + 1)) });

    expect(await screen.findByText('And 3 more. Narrow the filter.')).toBeTruthy();
  });

  it('offers the settings of each kind of title picked', async () => {
    adding();
    await pickDune();
    press(screen.getByRole('checkbox', { name: 'Shogun' }));

    press(screen.getByRole('button', { name: 'Options' }));

    expect(await screen.findByRole('combobox', { name: /^Monitored episodes/ })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: /^Available from/ })).toBeTruthy();
  });

  it('follows the picked titles and says how many', async () => {
    const done = adding({ answers: { 'POST /monitoring/bulk': { monitored: 1, failed: [] } } });
    await pickDune();

    press(screen.getByRole('button', { name: 'Monitor 1 title' }));

    await waitFor(() => expect(done).toEqual(['1 title monitored']));
  });

  it('lists the titles the server refused', async () => {
    const refused = { kind: 'movie', tmdbId: 438631, error: 'No indexer' };
    adding({ answers: { 'POST /monitoring/bulk': { monitored: 0, failed: [refused] } } });
    await pickDune();

    press(screen.getByRole('button', { name: 'Monitor 1 title' }));

    expect(await screen.findByText('1 title refused')).toBeTruthy();
    expect(screen.getByText('"Dune": No indexer')).toBeTruthy();
  });

  it('says why following failed', async () => {
    const failed = Response.json({ error: 'Disk full' }, { status: 500 });
    adding({ answers: { 'POST /monitoring/bulk': failed } });
    await pickDune();

    press(screen.getByRole('button', { name: 'Monitor 1 title' }));

    expect(await screen.findByText('Disk full')).toBeTruthy();
  });
});

describe('following titles from outside the library', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('asks for two letters before it searches', async () => {
    adding();

    press(await screen.findByRole('radio', { name: 'Outside the library' }));

    expect(await screen.findByText('Type at least two letters.')).toBeTruthy();
  });

  it('offers what TMDB finds, leaving out what the library follows', async () => {
    const found = [
      discoverEntry({ tmdbId: 1, title: 'Arrival' }),
      discoverEntry({ tmdbId: 2, title: 'Blade Runner' }),
    ];
    adding({
      monitored: [{ kind: 'movie', tmdbId: 1 }],
      answers: { '/discover/search': discovered(found) },
    });

    await searchOutside('ar');

    expect(await screen.findByRole('checkbox', { name: 'Blade Runner' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Arrival' })).toBeNull();
  });

  it('says so when TMDB finds nothing', async () => {
    adding({ answers: { '/discover/search': discovered([]) } });

    await searchOutside('zz');

    expect(await screen.findByText('Nothing found for this search.')).toBeTruthy();
  });

  it('says so when the search fails', async () => {
    adding({ answers: { '/discover/search': Response.json({}, { status: 500 }) } });

    await searchOutside('zz');

    expect(await screen.findByText('The search failed.')).toBeTruthy();
  });
});

describe('following titles on a phone', () => {
  it('keeps the two sources side by side', async () => {
    windowWidth(390);
    adding();

    expect(await screen.findByRole('radio', { name: 'In the library' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Outside the library' })).toBeTruthy();
  });
});
