import { metadata } from '@kromatv/client/test';
import { declared, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  episodeOf,
  heldSeason,
  heldShow,
  showOnTitlePage,
  TAKEN_REQUEST,
  titleServer,
  wantedSeason,
  wantedShow,
} from '#web/features/catalog/detail/title-stage.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { ReportDialog } from '#web/features/catalog/detail/report-dialog.component';
import { useTitleRequest } from '#web/features/catalog/detail/use-title-request.hook';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { SeasonSection } from './season-section.component';

const onPlay = vi.fn();

function Section({ view, openOn }: Readonly<{ view: TitleView; openOn?: number }>) {
  return <SeasonSection openOn={openOn} request={useTitleRequest(view)} onPlay={onPlay} />;
}

const show = (view: TitleView, openOn?: number) =>
  showOnTitlePage(<Section view={view} openOn={openOn} />);

const PENDING = { 'POST /requests': TAKEN_REQUEST };

const unlisted = (over: Parameters<typeof wantedSeason>[1] = {}) =>
  wantedShow({ seasons: [wantedSeason(1, { episodeCount: 0, ...over })] });

const stoppedAt = (positionMs: number) => ({
  itemId: 's1e1',
  positionMs,
  durationMs: 120_000,
  updatedAt: '2026-01-01T00:00:00Z',
});

const requestsIn = (asked: ReturnType<typeof titleServer>) =>
  asked.filter((one) => one.call === 'POST /requests').map((one) => one.body);

const gaps = () => screen.queryAllByRole('checkbox').map((row) => row.getAttribute('aria-label'));

const widths = () =>
  [...document.querySelectorAll('div')].map((element) => declared(element, 'width'));

const banner = () => document.querySelector('img[src*="banner"]');

const still = (name: string) =>
  document.querySelector(`img[src*="${name}"]`)?.getAttribute('src') ?? '';

beforeAll(() => import('#web/features/catalog/detail/report/report-panel.component'));
beforeEach(() => {
  titleServer();
  windowWidth(1280);
});

describe('the episodes on disk', () => {
  it('come before the cast of their season', async () => {
    const cast = [{ name: 'Adam Scott', character: 'Mark' }];

    await show(heldShow({ seasons: [heldSeason(1, { cast })] }));

    const episode = screen.getByText('Part 1.1');
    const heading = screen.getByRole('heading', { name: 'Cast and crew' });
    expect(
      episode.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('come before the cast of the show when their season names none', async () => {
    await show(heldShow({ cast: [{ name: 'Britt Lower', character: 'Helly' }] }));

    expect(screen.getByText('Britt Lower')).toBeTruthy();
  });

  it('ask for their picture at the size of a row', async () => {
    const art = metadata({ backdropUrl: '/api/images/pilot.webp' });
    const pilot = { ...episodeOf(1, 1), metadata: art };

    await show(heldShow({ seasons: [heldSeason(1, { episodes: [pilot] })] }));

    expect(still('pilot')).toMatch(/pilot\.webp\?w=240$/);
  });

  it('play when pressed', async () => {
    await show(heldShow());

    await press(/^Part 1.1/);

    expect(onPlay).toHaveBeenCalledWith('s1e1');
  });

  it('can be marked watched one by one', async () => {
    const asked = titleServer();
    await show(heldShow());

    await press('Mark as watched');

    expect(asked.map((one) => one.call)).toContain('PUT /watched/s1e1');
  });
});

describe('the row of an episode on disk', () => {
  it('says how long it runs and what happens in it', async () => {
    const pilot = mediaItem({
      ...episodeOf(1, 1),
      durationMs: 57 * 60_000,
      metadata: {
        provider: 'tmdb',
        tmdbId: 1,
        title: 'Pilot',
        overview: 'Mark wakes up.',
        genres: [],
        tmdbUrl: 'https://www.themoviedb.org/tv/95396',
      },
    });

    await show(heldShow({ seasons: [heldSeason(1, { episodes: [pilot] })] }));

    expect(screen.getByText('Episode 1 · 57min')).toBeTruthy();
    expect(screen.getByText('Mark wakes up.')).toBeTruthy();
  });

  it('shows how far it was watched, until it is watched', async () => {
    titleServer({ 'GET /progress': [stoppedAt(30_000)] });
    await show(heldShow());
    await waitFor(() => expect(widths()).toContain('25%'));

    await press('Mark as watched');

    expect(widths()).not.toContain('25%');
    expect(screen.getByRole('button', { name: 'Mark as unwatched' })).toBeTruthy();
  });

  it('shows an empty bar for one barely started', async () => {
    titleServer({ 'GET /progress': [stoppedAt(1)] });

    await show(heldShow());

    await waitFor(() => expect(widths()).toContain('0%'));
  });

  it.each([
    ['a viewer signed out', heldShow(), { user: null }],
    ['a show not on disk', wantedShow(), {}],
  ])('asks nothing about what was watched for %s', async (_, view, auth) => {
    const asked = titleServer();

    await showOnTitlePage(<Section view={view} />, auth);

    expect(screen.getByRole('heading', { name: 'Episodes' })).toBeTruthy();
    expect(asked.map((one) => one.call)).not.toContain('GET /progress');
  });

  it('lifts its play button under the pointer', async () => {
    await show(heldShow());
    const row = screen.getByRole('button', { name: /^Part 1.1/ });
    const lifted = () =>
      [...row.querySelectorAll('div')].some((one) => declared(one, 'transform') === 'scale(1.1)');
    const idle = lifted();

    fireEvent.pointerEnter(row);

    expect(idle).toBe(false);
    expect(lifted()).toBe(true);
  });

  it('reports a problem with that episode', async () => {
    await showOnTitlePage(
      <>
        <Section view={heldShow()} />
        <ReportDialog />
      </>,
    );

    await press('More actions');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report a problem' }));

    expect(await screen.findByRole('dialog', { name: 'S01E01 · Part 1.1' })).toBeTruthy();
  });
});

describe('the count over the list', () => {
  it('is there for a show with one season, which has no season posters', async () => {
    await show(heldShow());

    expect(screen.getByText('1 episode')).toBeTruthy();
  });

  it('is left to the season poster when it says the same', async () => {
    await show(heldShow({ seasons: [heldSeason(1), heldSeason(2, { episodeCount: 22 })] }));

    expect(screen.getAllByText('1 episode')).toHaveLength(1);
  });

  it('is of the episodes on hand when the season poster counts more', async () => {
    await show(
      heldShow({
        seasons: [heldSeason(1, { episodeCount: 10 }), heldSeason(2, { episodeCount: 22 })],
      }),
    );

    expect(screen.getByText('10 episodes')).toBeTruthy();
    expect(screen.getByText('1 episode')).toBeTruthy();
  });
});

describe('the banner over the episodes', () => {
  it('is there for a season that has one', async () => {
    await show(heldShow({ seasons: [heldSeason(1, { bannerUrl: '/api/images/banner.webp' })] }));

    const episode = screen.getByText('Part 1.1');
    expect(banner()?.compareDocumentPosition(episode)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('is left out for a season that has none', async () => {
    await show(heldShow());

    expect(screen.getByText('Part 1.1')).toBeTruthy();
    expect(banner()).toBeNull();
  });
});

describe('the season on screen', () => {
  const twoSeasons = heldShow({ seasons: [heldSeason(1), heldSeason(2)] });

  it('is the first one, until another is picked', async () => {
    await show(twoSeasons);
    const first = screen.queryByText('Part 1.1');

    await press(/Season 2/);

    expect(first).toBeTruthy();
    expect(screen.queryByText('Part 1.1')).toBeNull();
    expect(screen.getByText('Part 2.1')).toBeTruthy();
  });

  it('is the one the address names', async () => {
    await show(twoSeasons, 2);

    expect(screen.getByText('Part 2.1')).toBeTruthy();
  });

  it('is the first one when the address names one the show does not have', async () => {
    await show(twoSeasons, 7);

    expect(screen.getByText('Part 1.1')).toBeTruthy();
  });

  it('is none for a show with no season', async () => {
    await showOnTitlePage(
      <>
        <Section view={wantedShow({ seasons: [] })} />
        <p>More like this</p>
      </>,
    );

    expect(screen.queryByRole('heading', { name: 'Episodes' })).toBeNull();
    expect(screen.getByText('More like this')).toBeTruthy();
  });
});

describe('picking the episodes a season lacks', () => {
  const partHeld = heldShow({
    canRequest: true,
    seasons: [wantedSeason(1, { episodeCount: 3, episodes: [episodeOf(1, 1)] }), wantedSeason(2)],
  });

  it('lists them after the ones on disk, by number', async () => {
    await show(partHeld);

    expect(gaps()).toEqual(['Episode 2', 'Episode 3']);
  });

  it('asks for all the picked ones at once, and shows them on their way', async () => {
    const asked = titleServer(PENDING);
    await show(partHeld);

    await press('Episode 2', 'checkbox');
    await press('Episode 3', 'checkbox');
    await press('Request 2 episodes');

    expect(requestsIn(asked)).toEqual([
      {
        kind: 'show',
        tmdbId: 95396,
        seasons: null,
        episodes: [
          { season: 1, episode: 2 },
          { season: 1, episode: 3 },
        ],
      },
    ]);
    expect(gaps()).toEqual([]);
    expect(screen.getAllByText('Pending')).toHaveLength(2);
  });

  it('has no bar until one is picked, nor once the picks are cleared', async () => {
    await show(partHeld);
    const before = screen.queryByText(/selected/);
    await press('Episode 2', 'checkbox');
    const during = screen.queryByText('1 episode selected');

    await press('Clear');

    expect(before).toBeNull();
    expect(during).toBeTruthy();
    expect(screen.queryByText(/selected/)).toBeNull();
  });

  it('forgets the picks of a season that leaves the screen', async () => {
    await show(partHeld);
    await press('Episode 2', 'checkbox');

    await press(/Season 2/);

    expect(screen.queryByText(/selected/)).toBeNull();
  });

  it('keeps the picks when the season on screen is picked again', async () => {
    await show(partHeld);
    await press('Episode 2', 'checkbox');

    await press(/Season 1/);

    expect(screen.getByText('1 episode selected')).toBeTruthy();
  });

  it('is not offered to a viewer who may not ask for titles', async () => {
    await show({ ...partHeld, canRequest: false });

    expect(gaps()).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Request every season' })).toBeNull();
  });
});

describe('what TMDB says of the episodes a season lacks', () => {
  const LISTING = 'GET /discover/tv/95396/season/1';
  const hell = {
    episode: 1,
    name: 'Good News About Hell',
    overview: 'A new hire arrives.',
    stillUrl: '/api/images/hell.webp',
    airDate: '2022-02-18',
  };

  it('names them for a show not on disk', async () => {
    titleServer({ [LISTING]: { episodes: [hell] } });

    await show(wantedShow());

    expect(await screen.findByText('Good News About Hell')).toBeTruthy();
    expect(still('hell')).toMatch(/hell\.webp\?w=240$/);
    expect(screen.getByText('A new hire arrives.')).toBeTruthy();
    expect(screen.getByText('Episode 2')).toBeTruthy();
  });

  it.each([
    ['on disk, whose own server lists them', heldShow()],
    ['TMDB does not know', wantedShow({ tmdbId: null })],
  ])('is not asked for a show %s', async (_, view) => {
    const asked = titleServer();

    await show(view);

    expect(asked.map((one) => one.call).join()).not.toContain('/discover');
  });
});

describe('asking for whole seasons', () => {
  it('asks for the one on screen', async () => {
    const asked = titleServer(PENDING);
    await show(wantedShow());

    await press('Request season 1');

    expect(requestsIn(asked)).toEqual([{ kind: 'show', tmdbId: 95396, seasons: [1] }]);
    expect(screen.queryByRole('button', { name: 'Request season 1' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Request every season' })).toBeTruthy();
  });

  it('asks for every one still missing', async () => {
    const asked = titleServer(PENDING);
    await show(wantedShow());

    await press('Request every season');

    expect(requestsIn(asked)).toEqual([{ kind: 'show', tmdbId: 95396, seasons: null }]);
    expect(screen.queryByRole('button', { name: 'Request every season' })).toBeNull();
  });
});

describe('a season with no episode to list', () => {
  it('is asked for from its card', async () => {
    const asked = titleServer(PENDING);
    await show(unlisted({ name: 'In Perpetuity' }));

    await press('In Perpetuity');

    expect(requestsIn(asked)).toEqual([{ kind: 'show', tmdbId: 95396, seasons: [1] }]);
    expect(screen.getByText('Pending')).toBeTruthy();
  });

  it('is named by its number when it has no name', async () => {
    await show(unlisted());

    expect(screen.getByRole('button', { name: 'Season 1' })).toBeTruthy();
    expect(screen.getByText('Not out yet')).toBeTruthy();
  });

  it('lights its plus under the pointer', async () => {
    await show(unlisted({ episodesAvailable: 2 }));
    const card = screen.getByRole('button', { name: 'Season 1' });
    const plus = () => card.querySelector('svg')?.getAttribute('stroke');
    const idle = plus();

    fireEvent.pointerEnter(card);

    expect(plus()).not.toBe(idle);
  });

  it('only says where it is once it is all here', async () => {
    await show(unlisted({ available: true }));

    expect(screen.getByText('Available')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Season 1' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
  });

  it('cannot be asked for by a viewer who may not ask for titles', async () => {
    const asked = titleServer(PENDING);
    await show({ ...unlisted(), canRequest: false });

    await press('Season 1');

    expect(requestsIn(asked)).toEqual([]);
    expect(screen.queryByText('Pending')).toBeNull();
  });
});
