// @vitest-environment jsdom
import type { SlotProps } from '@kromatv/module-sdk';
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MonitoringSearch } from './monitoring-search.component';
import { scoredRelease } from './release.fixture';
import { ledgerEpisode } from './request-ledger.fixture';
import { isHeld, onStage, pressButton } from './stage.fixture';

type Asked = SlotProps['monitoring.search'];

const SEARCH_NOW = 'POST /acquisition/titles/show/126308/search-now';
const SEARCH = 'POST /acquisition/titles/show/126308/search';
const RELEASES = { releases: [scoredRelease()], indexers: [] };

function open(asked: Partial<Asked> = {}, answers: Answers = {}, permissions: string[] = []) {
  const title: Asked = {
    kind: 'show',
    tmdbId: 126308,
    title: 'Shogun',
    season: null,
    episode: null,
    compact: false,
    ...asked,
  };
  return onStage(<MonitoringSearch {...title} />, answers, permissions);
}

describe('improving a title from the library', () => {
  it('fetches nothing until it is asked to', () => {
    const { requests } = open();

    expect(requests).toEqual([]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['everything a show is missing', {}, []],
    ['the one episode it stands on', { season: 1, episode: 7 }, [{ season: 1, episode: 7 }]],
  ])('searches %s', async (_, asked, units) => {
    const { requests } = open(asked, { [SEARCH_NOW]: { started: true } });

    pressButton('acq.improveNow');

    await waitFor(() => expect(requests).toEqual([{ route: SEARCH_NOW, body: { units } }]));
  });

  it('searches a film whole', async () => {
    const route = 'POST /acquisition/titles/movie/126308/search-now';
    const { requests } = open({ kind: 'movie' }, { [route]: { started: true } });

    pressButton('acq.improveNow');

    await waitFor(() => expect(requests).toEqual([{ route, body: { units: [] } }]));
  });

  it('searches a season as the episodes its ledger holds', async () => {
    const ledger = { season: 1, episodes: [ledgerEpisode(1), ledgerEpisode(2)] };
    const { requests } = open(
      { season: 1 },
      { 'GET /monitoring/show/126308/ledger/1': ledger, [SEARCH_NOW]: { started: true } },
    );

    pressButton('acq.improveNow');

    const units = [
      { season: 1, episode: 1 },
      { season: 1, episode: 2 },
    ];
    await waitFor(() => expect(requests.at(-1)).toEqual({ route: SEARCH_NOW, body: { units } }));
  });

  it('takes one press at a time', async () => {
    open({ compact: true }, { [SEARCH_NOW]: { started: true } });

    pressButton('acq.improveOf {"name":"Shogun"}');

    expect(isHeld('acq.improveOf {"name":"Shogun"}')).toBe(true);
    await waitFor(() => expect(isHeld('acq.improveOf {"name":"Shogun"}')).toBe(false));
  });
});

describe('searching a title by hand', () => {
  it.each([
    { what: 'a whole show', asked: {}, scope: { kind: 'all' }, name: 'Shogun' },
    {
      what: 'a season',
      asked: { season: 1 },
      scope: { kind: 'season', season: 1 },
      name: 'Shogun acq.seasonNumber',
    },
    {
      what: 'an episode',
      asked: { season: 1, episode: 7 },
      scope: { kind: 'episode', season: 1, episode: 7 },
      name: 'Shogun S01E07',
    },
  ])('opens the releases of $what under its name', async ({ asked, scope, name }) => {
    const { requests } = open(asked, { [SEARCH]: RELEASES });

    pressButton('acq.manualSearch');

    const heading = await screen.findByRole('heading', { name: /acq\.searchFor/ });
    expect(heading.textContent).toContain(name);
    expect(await screen.findByText('Shogun.S01E01.1080p.WEB-DL')).toBeTruthy();
    expect(requests).toEqual([{ route: SEARCH, body: { scope } }]);
  });

  it('opens the releases of a film', async () => {
    const route = 'POST /acquisition/titles/movie/126308/search';
    const { requests } = open({ kind: 'movie', season: 1 }, { [route]: RELEASES });

    pressButton('acq.manualSearch');

    await waitFor(() => expect(requests).toEqual([{ route, body: { scope: { kind: 'movie' } } }]));
  });

  it('forgets the results once they are closed', async () => {
    open({}, { [SEARCH]: RELEASES });
    pressButton('acq.manualSearch');
    await screen.findByText('Shogun.S01E01.1080p.WEB-DL');

    pressButton('common.close');

    await waitFor(() => expect(screen.queryByText('Shogun.S01E01.1080p.WEB-DL')).toBeNull());
  });

  it.each(['library.manage', 'requests.manage', 'settings.manage'])(
    'offers the download to an account that holds %s',
    async (permission) => {
      open({}, { [SEARCH]: RELEASES }, [permission]);

      pressButton('acq.manualSearch');

      expect(await screen.findByRole('button', { name: 'acq.grab.take' })).toBeTruthy();
    },
  );

  it('only shows the releases to an account that may not download', async () => {
    open({}, { [SEARCH]: RELEASES });

    pressButton('acq.manualSearch');

    await screen.findByText('Shogun.S01E01.1080p.WEB-DL');
    expect(screen.queryByRole('button', { name: 'acq.grab.take' })).toBeNull();
  });

  it('names what it searches on the icons of a compact row', async () => {
    const { requests } = open({ season: 1, episode: 7, compact: true }, { [SEARCH]: RELEASES });

    pressButton('acq.manualSearchOf {"name":"Shogun S01E07"}');

    await waitFor(() => expect(requests.map((sent) => sent.route)).toEqual([SEARCH]));
    expect(screen.queryByText('acq.manualSearch')).toBeNull();
  });
});
