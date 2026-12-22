// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { scoredRelease } from './release.fixture';
import { ledgerEpisode, ledgerSeason, requestLedger } from './request-ledger.fixture';
import { openPanel, openShow, routesOf, seasonChip } from './request-search-panel.fixture';
import { press, pressButton } from './stage.fixture';

const seen = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => seen.navigate }));

const RESULTS = { releases: [scoredRelease()], indexers: [] };

beforeEach(() => seen.navigate.mockReset());

describe('the catalogue of a requested show', () => {
  it('opens on the first season the library is short of', async () => {
    const stage = openPanel({
      ledger: requestLedger({ seasons: [ledgerSeason(1, { onDisk: 10 }), ledgerSeason(2)] }),
      answers: {
        'GET /requests/r1/ledger/2': {
          season: 2,
          episodes: [ledgerEpisode(1, { season: 2, name: 'Return' })],
        },
      },
    });

    expect(await screen.findByText('Return')).toBeTruthy();
    expect(routesOf(stage)).not.toContain('GET /requests/r1/ledger/1');
  });

  it('reads another season when its chip is pressed', async () => {
    await openShow({
      ledger: requestLedger({ seasons: [ledgerSeason(1), ledgerSeason(2)] }),
      answers: {
        'GET /requests/r1/ledger/2': {
          season: 2,
          episodes: [ledgerEpisode(1, { season: 2, name: 'Return' })],
        },
      },
    });

    press(seasonChip(2));

    expect(await screen.findByText('Return')).toBeTruthy();
    expect(screen.queryByText('Part 1')).toBeNull();
  });

  it('reads the specials like any other season', async () => {
    const stage = await openShow({
      ledger: requestLedger({ seasons: [ledgerSeason(1), ledgerSeason(0)] }),
      answers: {
        'GET /requests/r1/ledger/0': {
          season: 0,
          episodes: [ledgerEpisode(1, { season: 0, name: 'Making of' })],
        },
      },
    });

    press(seasonChip(0));

    expect(await screen.findByText('Making of')).toBeTruthy();
    expect(routesOf(stage)).toContain('GET /requests/r1/ledger/0');
  });

  it('claims nothing while the ledger is still being read', () => {
    openPanel();

    expect(screen.queryByText('requests.ledgerEmpty')).toBeNull();
    expect(screen.queryAllByRole('button')).toEqual([]);
  });

  it('says the ledger could not be read, and why when the server says it', async () => {
    openPanel({ ledger: new Error('no such title') });

    expect(await screen.findByText('requests.ledgerFailed')).toBeTruthy();
    expect(screen.getByText('no such title')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'requests.editCoverage' })).toBeNull();
  });

  it('keeps the words of a failed request to itself when the server gave no reason', async () => {
    openPanel({ ledger: new Error('') });

    const failure = await screen.findByRole('alert');

    expect(failure.textContent).toBe('requests.ledgerFailed');
  });

  it('says the episodes of a season could not be read, with the others still in reach', async () => {
    openPanel({
      ledger: requestLedger({ seasons: [ledgerSeason(1), ledgerSeason(2)] }),
      answers: {
        'GET /requests/r1/ledger/1': new Error('no such season'),
        'GET /requests/r1/ledger/2': {
          season: 2,
          episodes: [ledgerEpisode(1, { season: 2, name: 'Return' })],
        },
      },
    });
    const failure = await screen.findByText('requests.ledgerFailed');
    const reason = screen.queryByText('no such season');

    press(seasonChip(2));

    expect(await screen.findByText('Return')).toBeTruthy();
    expect(reason).not.toBeNull();
    expect(failure.isConnected).toBe(false);
  });

  it('opens the page of a show the library holds from one of its episodes', async () => {
    await openShow({
      ledger: requestLedger({ localId: 's-9' }),
      answers: {
        'GET /requests/r1/ledger/1': {
          season: 1,
          episodes: [ledgerEpisode(1, { onDisk: true, itemId: 'e-1' })],
        },
      },
    });

    pressButton('requests.openEpisodePage');

    expect(seen.navigate).toHaveBeenCalledWith({ to: '/shows/$id', params: { id: 's-9' } });
  });

  it('offers no page for a show the library does not hold', async () => {
    await openShow({
      answers: {
        'GET /requests/r1/ledger/1': {
          season: 1,
          episodes: [ledgerEpisode(1, { onDisk: true, itemId: 'e-1' })],
        },
      },
    });

    expect(screen.queryByRole('button', { name: 'requests.openEpisodePage' })).toBeNull();
  });

  it('shows the media details of an episode on disk', async () => {
    const stage = await openShow({
      answers: {
        'GET /requests/r1/ledger/1': {
          season: 1,
          episodes: [ledgerEpisode(1, { onDisk: true, itemId: 'e-1' })],
        },
      },
    });

    pressButton('mediaInfo.title');

    expect(stage.shownFiles).toEqual(['e-1: Part 1']);
  });
});

describe('a search from the catalogue', () => {
  it('looks for the whole open season and lists what it found', async () => {
    await openShow({
      answers: { 'GET /requests/r1/search?scope=season&season=1': RESULTS },
    });

    pressButton('requests.searchThisSeason {"number":1}');

    expect(await screen.findByText('Shogun.S01E01.1080p.WEB-DL')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'acq.searchFor {"subject":"Shogun"}' }),
    ).toBeTruthy();
  });

  it('looks for the one episode whose search is pressed', async () => {
    await openShow({
      answers: {
        'GET /requests/r1/ledger/1': {
          season: 1,
          episodes: [ledgerEpisode(1, { airDate: '2027-01-01' }), ledgerEpisode(2)],
        },
        'GET /requests/r1/search?scope=episode&season=1&episode=2': RESULTS,
      },
    });

    pressButton('requests.searchThisEpisode');

    expect(await screen.findByText('Shogun.S01E01.1080p.WEB-DL')).toBeTruthy();
  });

  it('grabs a release it listed', async () => {
    const stage = await openShow({
      answers: {
        'GET /requests/r1/search?scope=season&season=1': RESULTS,
        'POST /requests/r1/grab': {},
      },
    });
    pressButton('requests.searchThisSeason {"number":1}');
    await screen.findByText('Shogun.S01E01.1080p.WEB-DL');

    pressButton('acq.grab.take');

    expect(await screen.findByText('requests.grabbed Shogun.S01E01.1080p.WEB-DL')).toBeTruthy();
    expect(stage.requests).toContainEqual({
      route: 'POST /requests/r1/grab',
      body: { guid: 'g1', indexerId: 'i1', scope: 'season', season: 1 },
    });
  });

  it('forgets the answer once its dialog is closed', async () => {
    await openShow({
      answers: { 'GET /requests/r1/search?scope=season&season=1': RESULTS },
    });
    pressButton('requests.searchThisSeason {"number":1}');
    await screen.findByText('Shogun.S01E01.1080p.WEB-DL');

    pressButton('common.close');

    await waitFor(() => expect(screen.queryByText('Shogun.S01E01.1080p.WEB-DL')).toBeNull());
  });
});

describe('a requested film', () => {
  it('is searched as a whole, with no coverage to edit', async () => {
    openPanel({
      kind: 'movie',
      ledger: requestLedger({ kind: 'movie', seasons: [] }),
      answers: { 'GET /requests/r1/search?scope=movie': RESULTS },
    });
    await screen.findByRole('button', { name: 'requests.searchNow' });

    pressButton('requests.searchNow');

    expect(await screen.findByText('Shogun.S01E01.1080p.WEB-DL')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'requests.editCoverage' })).toBeNull();
  });
});

describe('switching to the free search', () => {
  it('aims it at the title and the season the catalogue was showing', async () => {
    await openShow();

    press(screen.getByRole('radio', { name: 'requests.modeFree' }));

    expect(screen.getByLabelText('requests.freeSearchLabel')).toHaveProperty('value', 'Shogun');
    expect(screen.getByLabelText('requests.colSeasonShort')).toHaveProperty('value', '1');
    expect(screen.queryByText('Part 1')).toBeNull();
  });
});
