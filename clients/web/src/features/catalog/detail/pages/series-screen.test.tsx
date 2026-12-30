import { Show } from '@kromatv/client/media';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  episodeOf,
  heldSeason,
  heldShow,
  showOnTitlePage,
  titleServer,
  wantedSeason,
} from '#web/features/catalog/detail/title-stage.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { SeriesScreen } from './series-screen.component';
import { watchSights } from './sights.fixture';

const SILO = Show.parse({
  id: 'sh2',
  title: 'Silo',
  year: 2023,
  library: 'lib',
  video: null,
  addedAt: '2026-01-01T00:00:00Z',
  metadata: null,
  seasonCount: 2,
  episodeCount: 20,
});

const Together = () => <p>watch together</p>;

const names = (role: string) => screen.queryAllByRole(role).map((one) => one.textContent);

const seasonOf = (number: number, over: Parameters<typeof heldSeason>[1] = {}) =>
  heldSeason(number, {
    episodeCount: 8,
    episodesAvailable: 8,
    episodes: Array.from({ length: 8 }, (_, at) => episodeOf(number, at + 1)),
    ...over,
  });

const open = (over: Parameters<typeof heldShow>[0], similar: readonly Show[] = []) =>
  showOnTitlePage(<SeriesScreen initial={heldShow(over)} similar={similar} together={Together} />);

const seasons = () =>
  screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);

beforeEach(() => {
  titleServer();
  watchSights();
});

describe('the new page of a series', () => {
  const cast = [{ name: 'Adam Scott', character: 'Mark', profileUrl: null }];

  it('says which episode comes next, then lists the episodes before who plays in it', async () => {
    await open({ cast, seasons: [seasonOf(1), seasonOf(2)] });

    expect(screen.getByText('Up next · Season 1, episode 1')).toBeTruthy();
    expect(names('heading')).toEqual(['Severance', 'Episodes', 'Season 1', 'Cast and crew']);
  });

  it('says no time of an end, which is for a film', async () => {
    await open({ playable: { ...episodeOf(1, 1), durationMs: 2_400_000 }, seasons: [seasonOf(1)] });

    expect(screen.queryByText(/^Ends at /)).toBeNull();
  });

  it('names the people of a season when the series names none', async () => {
    await open({ seasons: [seasonOf(1), seasonOf(2, { cast })] });

    expect(screen.getByText('Adam Scott')).toBeTruthy();
  });

  it('goes on with the next season each time its end comes near', async () => {
    const sights = watchSights();
    await open({ seasons: [seasonOf(1), seasonOf(2), seasonOf(3)] });
    const opening = seasons();

    await sights.reach();
    const further = seasons();
    await sights.reach();

    expect(opening).toEqual(['Season 1']);
    expect(further).toEqual(['Season 1', 'Season 2']);
    expect(seasons()).toEqual(['Season 1', 'Season 2', 'Season 3']);
    expect(sights.watched()).toBe(0);
  });

  it('begins its list at the season picked among the posters', async () => {
    await open({ seasons: [seasonOf(1), seasonOf(2), seasonOf(3)] });

    await press(/^Season 2/);

    expect(seasons()).toEqual(['Season 2']);
    expect(screen.getByText('Part 2.1')).toBeTruthy();
  });

  it('begins its list with the season being watched', async () => {
    await open({ playable: episodeOf(2, 3), seasons: [seasonOf(1), seasonOf(2), seasonOf(3)] });

    expect(seasons()).toEqual(['Season 2']);
  });

  it('shows the banner a season has for itself, not the one they share', async () => {
    const shared = { bannerUrl: '/banner-show.jpg' };

    await open({ seasons: [seasonOf(1, { bannerUrl: '/banner-1.jpg' }), seasonOf(2, shared)] });
    await open({ seasons: [seasonOf(1, shared), seasonOf(2, shared)] });

    expect(document.querySelectorAll('img[src*="banner-1"]')).toHaveLength(1);
    expect(document.querySelectorAll('img[src*="banner-show"]')).toHaveLength(0);
  });

  it('goes past a long list to who plays in it', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    await open({ cast, seasons: [seasonOf(1), seasonOf(2)] }, [SILO]);

    await press('Cast and crew');

    expect(scrolled).toHaveBeenCalledOnce();
    expect(document.activeElement?.textContent).toContain('Adam Scott');
  });

  it('keeps the next season back from a viewer who went past the list, until they return', async () => {
    const sights = watchSights();
    await open({ cast, seasons: [seasonOf(1), seasonOf(2)] });

    await sights.reach(40);
    const passed = seasons();
    await sights.reach();

    expect(passed).toEqual(['Season 1']);
    expect(seasons()).toEqual(['Season 1', 'Season 2']);
  });

  it('goes past a long list to the series like it when nobody is named', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    await open({ seasons: [seasonOf(1), seasonOf(2)] }, [SILO]);

    await press('Similar titles');

    expect(scrolled).toHaveBeenCalledOnce();
    expect(document.activeElement?.textContent).toContain('Silo');
  });

  it('offers no other season and no way past the list to a series of one episode', async () => {
    await open({ seasons: [seasonOf(1, { episodes: [episodeOf(1, 1)] })] }, [SILO]);

    expect(seasons()).toEqual(['Season 1', 'Silo']);
    expect(screen.queryByRole('button', { name: /^Season 1/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Similar titles' })).toBeNull();
  });

  it('leaves out a season with nothing to play when nobody may ask for it', async () => {
    await open({ seasons: [seasonOf(1), wantedSeason(2)] });

    expect(screen.queryByText('Season 2')).toBeNull();
  });
});
