// @vitest-environment jsdom
import { type LedgerEpisode, type LedgerSeason, RequestId } from '@kromatv/client/requests';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CoverageDraft } from './coverage-draft';
import { ledgerEpisode, ledgerSeason, requestLedger } from './request-ledger.fixture';
import { RequestLedger } from './request-ledger.component';
import { onStage, pick, press, pressButton } from './stage.fixture';

const seen = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => seen.navigate }));

const DISK = { onDisk: true, itemId: 'e-1' };

interface Opening {
  seasons?: LedgerSeason[];
  season?: number | null;
  episodes?: LedgerEpisode[] | null;
  draft?: CoverageDraft | null;
}

function openLedger({
  seasons = [ledgerSeason(1), ledgerSeason(2)],
  season = 1,
  episodes = [ledgerEpisode(1)],
  draft = null,
}: Opening = {}) {
  const openSeason = vi.fn();
  const onDraft = vi.fn();
  const onSearch = vi.fn();
  const requestId = RequestId.parse('r1');
  const ledger = requestLedger({ seasons, localId: 's-9' });
  const { shownFiles } = onStage(
    <RequestLedger
      catalog={{
        requestId,
        ledger,
        failure: null,
        season,
        episodes,
        episodesFailure: null,
        openSeason,
      }}
      ledger={ledger}
      draft={draft}
      onDraft={onDraft}
      onSearch={onSearch}
    />,
  );
  return { openSeason, onDraft, onSearch, shownFiles };
}

const openEpisode = (fields: Parameters<typeof ledgerEpisode>[1]) =>
  openLedger({ episodes: [ledgerEpisode(1, fields)] });

const taking = (seasons: number[], episodes: string[]): CoverageDraft => ({
  seasons: new Set(seasons),
  episodes: new Set(episodes),
});

const chip = (season: number) =>
  screen.getByRole('button', { name: `content.seasonShort {"number":${season}} · 0/10` });

const isMarked = (season: number) => chip(season).getAttribute('aria-pressed') === 'true';

const offers = (name: string) => screen.queryByRole('button', { name }) !== null;

beforeEach(() => seen.navigate.mockReset());

describe('a ledger with nothing to list', () => {
  it('says so when the title has no season', () => {
    openLedger({ seasons: [], season: null, episodes: null });

    expect(screen.getByText('requests.ledgerEmpty')).toBeTruthy();
    expect(screen.getByText('requests.ledgerEmptyHint')).toBeTruthy();
  });

  it('says so when the open season has no episode', () => {
    openLedger({ episodes: [] });

    expect(screen.getByText('requests.ledgerEmpty')).toBeTruthy();
    expect(chip(1)).toBeTruthy();
  });

  it('keeps the seasons in reach while the episodes are being read', () => {
    openLedger({ episodes: null });

    expect(chip(2)).toBeTruthy();
    expect(screen.queryByText('requests.ledgerEmpty')).toBeNull();
  });
});

describe('the seasons of a ledger', () => {
  it('mark the open one and open another on a press', () => {
    const { openSeason } = openLedger();

    press(chip(2));

    expect([isMarked(1), isMarked(2)]).toEqual([true, false]);
    expect(openSeason).toHaveBeenCalledWith(2);
  });

  it.each([
    [8, 0],
    [9, 1],
  ])('with %i of them take %i select', (count, selects) => {
    openLedger({ seasons: Array.from({ length: count }, (_, at) => ledgerSeason(at + 1)) });

    expect(screen.queryAllByRole('combobox')).toHaveLength(selects);
  });

  it('open from the select of a long show', () => {
    const seasons = Array.from({ length: 9 }, (_, at) => ledgerSeason(at + 1));
    const { openSeason } = openLedger({ seasons });

    pick('requests.colSeasonShort', 'content.seasonShort {"number":9} · 0/10');

    expect(openSeason).toHaveBeenCalledWith(9);
  });

  it('are searched whole once one is open', () => {
    const { onSearch } = openLedger({ season: 2 });

    pressButton('requests.searchThisSeason {"number":2}');

    expect(onSearch).toHaveBeenCalledWith({ scope: 'season', season: 2 });
  });

  it('offer no search until one is open', () => {
    openLedger({ season: null, episodes: null });

    expect(screen.queryByRole('button', { name: /searchThisSeason/ })).toBeNull();
  });
});

describe('an episode of a ledger', () => {
  it.each([
    ['requests.stateOnDisk', DISK],
    ['requests.stateQueued', { wantedStatus: 'grabbed' }],
    ['requests.stateUnaired', { airDate: '2027-01-01' }],
    ['requests.stateMissing', {}],
    ['requests.stateUntracked', { wantedId: null, wantedStatus: null }],
  ])('says %s', (state, fields) => {
    openEpisode(fields);

    expect(screen.getByText(state)).toBeTruthy();
  });

  it('gives its number, its name and the day it aired', () => {
    openEpisode({ episode: 4, name: 'Anjin' });

    expect(screen.getByText('E04')).toBeTruthy();
    expect(screen.getByText('Anjin')).toBeTruthy();
    expect(screen.getByText('Feb 27, 2024')).toBeTruthy();
  });

  it('stands in for a name and a date nobody knows', () => {
    openEpisode({ name: null, airDate: null });

    expect(screen.getByText('requests.episodeUnnamed')).toBeTruthy();
    expect(screen.getByText('-')).toBeTruthy();
  });

  it('names the quality of the file the library holds', () => {
    const video = { codec: 'hevc', width: 3840, height: 2160, hdr: false, bitDepth: 10 };

    openEpisode({ ...DISK, video });

    expect(screen.getByText('4K')).toBeTruthy();
  });
});

describe('what an episode of a ledger offers', () => {
  it('is its details, its show and a better file once on disk', () => {
    const { shownFiles, onSearch } = openEpisode(DISK);

    pressButton('mediaInfo.title');
    pressButton('requests.openEpisodePage');
    pressButton('requests.searchBetter');

    expect(shownFiles).toEqual(['e-1: Part 1']);
    expect(seen.navigate).toHaveBeenCalledWith({ to: '/shows/$id', params: { id: 's-9' } });
    expect(onSearch).toHaveBeenCalledWith({ scope: 'episode', season: 1, episode: 1 });
  });

  it('is only a search while it is missing', () => {
    openEpisode({});

    expect(offers('requests.searchThisEpisode')).toBe(true);
    expect(offers('mediaInfo.title')).toBe(false);
    expect(offers('requests.openEpisodePage')).toBe(false);
  });

  it('is nothing before it airs', () => {
    openEpisode({ airDate: '2027-01-01' });

    expect(offers('requests.searchThisEpisode')).toBe(false);
  });
});

describe('a ledger while its coverage is being edited', () => {
  it('ticks each episode the draft takes and offers nothing else', () => {
    openLedger({
      draft: taking([], ['1:1']),
      episodes: [ledgerEpisode(1, DISK), ledgerEpisode(2, { name: null })],
    });

    expect(screen.getByRole('checkbox', { name: 'E01 Part 1', checked: true })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'E02', checked: false })).toBeTruthy();
    expect(screen.getAllByRole('button')).toEqual([chip(1), chip(2)]);
  });

  it('breaks a whole season into the episodes left when one is unticked', () => {
    const { onDraft } = openLedger({
      draft: taking([1], []),
      episodes: [ledgerEpisode(1), ledgerEpisode(2)],
    });

    press(screen.getByRole('checkbox', { name: 'E01 Part 1' }));

    expect(onDraft).toHaveBeenCalledWith(taking([], ['1:2']));
  });

  it('marks each season the draft takes any of', () => {
    openLedger({
      draft: taking([1], ['2:1']),
      seasons: [ledgerSeason(1), ledgerSeason(2), ledgerSeason(3)],
    });

    expect([1, 2, 3].map(isMarked)).toEqual([true, true, false]);
  });

  it('drops a season taken whole and takes the rest of one taken in part', () => {
    const { onDraft } = openLedger({ draft: taking([1], ['2:1']) });

    press(chip(1));
    press(chip(2));

    expect(onDraft.mock.calls).toEqual([[taking([], ['2:1'])], [taking([1, 2], [])]]);
  });

  it('drops a season every one of whose episodes was picked', () => {
    const { onDraft } = openLedger({ draft: taking([], ['1:1']) });

    press(chip(1));

    expect(onDraft).toHaveBeenCalledWith(taking([], []));
  });
});
