// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { manualRelease } from './release.fixture';
import { RequestFreeSearch } from './request-free-search.component';
import { fill, isHeld, onStage, press, pressButton } from './stage.fixture';

const SEARCH = 'POST /acquisition/search';
const ADD = 'POST /acquisition/add';

const FOUND = {
  releases: [manualRelease()],
  indexers: [{ id: 'i1', name: 'Prowl', found: 1, error: null, elapsedMs: 40 }],
};

const film = (answers: Answers = {}) =>
  onStage(<RequestFreeSearch title="Heat" kind="movie" season={null} canGrab />, answers);

const show = (season: number | null, answers: Answers = {}) =>
  onStage(<RequestFreeSearch title="Shogun" kind="show" season={season} canGrab />, answers);

const target = (name: string) => press(screen.getByRole('radio', { name }));

async function sweep(answers: Answers = {}) {
  const stage = film({ [SEARCH]: FOUND, ...answers });
  pressButton('requests.searchNow');
  await screen.findByText('Heat.1995.1080p.BluRay');
  return stage;
}

describe('what a free search asks', () => {
  it('starts on the title of a film, with no number to give', () => {
    film();

    expect(screen.getByLabelText('requests.freeSearchLabel')).toHaveProperty('value', 'Heat');
    expect(screen.queryByLabelText('requests.colSeasonShort')).toBeNull();
    expect(screen.queryByLabelText('requests.colEpisodeShort')).toBeNull();
    expect(screen.getByText('requests.freeSearchWillAsk {"query":"Heat"}')).toBeTruthy();
  });

  it('starts on the season a show was open at', () => {
    show(3);

    expect(screen.getByLabelText('requests.colSeasonShort')).toHaveProperty('value', '3');
    expect(screen.getByText('requests.freeSearchWillAsk {"query":"Shogun S03"}')).toBeTruthy();
  });

  it('follows the season typed in', () => {
    show(3);

    fill('requests.colSeasonShort', '4');

    expect(screen.getByText('requests.freeSearchWillAsk {"query":"Shogun S04"}')).toBeTruthy();
  });

  it('asks for the episode number once an episode is hunted', async () => {
    const stage = show(3, { [SEARCH]: { releases: [], indexers: [] } });

    target('requests.targetEpisode');
    fill('requests.colEpisodeShort', '7');
    pressButton('requests.searchNow');

    await screen.findByText('requests.noReleases');
    expect(stage.requests).toEqual([
      { route: SEARCH, body: { query: 'Shogun', kind: 'episode', season: 3, episode: 7 } },
    ]);
  });

  it('cannot run without the number its target needs', () => {
    show(null);

    expect(isHeld('requests.searchNow')).toBe(true);
  });

  it('previews nothing once the field is emptied', () => {
    film();

    fill('requests.freeSearchLabel', '');

    expect(screen.queryByText(/requests\.freeSearchWillAsk/)).toBeNull();
    expect(isHeld('requests.searchNow')).toBe(true);
  });
});

describe('what a free search answers', () => {
  it('says what it is for before it has run', () => {
    film();

    expect(screen.getByText('requests.freeSearchIdle')).toBeTruthy();
    expect(screen.getByText('requests.freeSearchIdleHint')).toBeTruthy();
  });

  it('lists the releases and what each indexer found', async () => {
    await sweep();

    expect(screen.getByText('acq.indexerFound {"count":1}')).toBeTruthy();
    expect(screen.queryByText('requests.freeSearchIdle')).toBeNull();
  });

  it('says why the sweep failed instead of looking idle', async () => {
    film({ [SEARCH]: new Error('no indexer') });

    pressButton('requests.searchNow');

    expect(await screen.findByText('no indexer')).toBeTruthy();
    expect(screen.queryByText('requests.freeSearchIdle')).toBeNull();
  });
});

describe('grabbing from a free search', () => {
  it('sends what the release says it is', async () => {
    const stage = await sweep({ [ADD]: { id: 'd1' } });

    pressButton('requests.grab');

    expect(await screen.findByText('requests.grabbed Heat.1995.1080p.BluRay')).toBeTruthy();
    expect(stage.requests.at(-1)).toEqual({
      route: ADD,
      body: {
        magnetOrUrl: 'https://indexer.test/heat.torrent',
        protocol: 'torrent',
        releaseTitle: 'Heat.1995.1080p.BluRay',
        kind: 'movie',
        title: 'Heat',
        year: 1995,
        season: null,
        episode: null,
        tmdbId: null,
        onlyFiles: null,
        detailsUrl: null,
      },
    });
  });

  it('says why a grab failed and lets it be tried again', async () => {
    await sweep({ [ADD]: new Error('disk full') });

    pressButton('requests.grab');

    expect(await screen.findByText('disk full')).toBeTruthy();
    expect(isHeld('requests.grab')).toBe(false);
  });
});
