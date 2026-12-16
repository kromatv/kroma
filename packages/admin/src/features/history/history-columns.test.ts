import type { PlayEntry } from '@kromatv/client/admin';
import { ItemId, ShowId } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import {
  HISTORY_COLUMNS,
  ITEM_HISTORY_COLUMNS,
  kindKey,
  titleLines,
  titlePage,
} from '#admin/features/history/history-columns';
import { HISTORY_SORTS } from '#admin/features/history/history-query';

const play = (fields: Partial<PlayEntry>): PlayEntry => ({
  id: 'p1',
  username: 'max',
  inCatalog: true,
  kind: 'movie',
  title: 'Arrival',
  startedAt: 0,
  endedAt: 0,
  watchedMs: 0,
  ...fields,
});

describe("the watch history's columns", () => {
  it('reads the account, the kind, the title, the player, the platform, when and for how long', () => {
    expect(HISTORY_COLUMNS.map((column) => column.column)).toEqual([
      'username',
      'kind',
      'title',
      'player',
      'device',
      'endedAt',
      'watchedMs',
    ]);
  });

  it('drops the title from one title of its own', () => {
    expect(ITEM_HISTORY_COLUMNS.map((column) => column.column)).not.toContain('title');
  });

  it('keeps every column on a narrow screen, each with a floor the table scrolls to', () => {
    for (const column of [...HISTORY_COLUMNS, ...ITEM_HISTORY_COLUMNS]) {
      expect(column.from).toBeUndefined();
      expect(column.min).toBeGreaterThan(0);
    }
  });

  it('draws a column for every order the address can name', () => {
    const drawn = HISTORY_COLUMNS.map((column) => column.column);

    expect([...drawn].sort()).toEqual([...HISTORY_SORTS].sort());
  });
});

describe("a row's title", () => {
  it('is the film on one line', () => {
    expect(titleLines(play({ title: 'Arrival' }))).toEqual({ lead: 'Arrival', detail: null });
  });

  it('names the series, the season, the episode number and the episode', () => {
    const episode = play({
      title: 'Chikhai Bardo',
      showTitle: 'Severance',
      season: 2,
      episode: 7,
    });

    expect(titleLines(episode)).toEqual({
      lead: 'Severance',
      detail: 'S2E7 · Chikhai Bardo',
    });
  });

  it('still names the series when the log kept no season number', () => {
    const episode = play({ title: 'Pilot', showTitle: 'Severance' });

    expect(titleLines(episode)).toEqual({ lead: 'Severance', detail: 'Pilot' });
  });
});

describe('the page a row opens', () => {
  it('is the series an episode belongs to, rather than the episode', () => {
    const episode = play({
      kind: 'episode',
      itemId: ItemId.parse('ep7'),
      showId: ShowId.parse('sev'),
    });

    expect(titlePage(episode)).toEqual({ page: 'show', id: 'sev' });
  });

  it('is the film itself', () => {
    expect(titlePage(play({ kind: 'movie', itemId: ItemId.parse('arrival') }))).toEqual({
      page: 'movie',
      id: 'arrival',
    });
  });

  it('is nowhere once the title has left the catalog', () => {
    const gone = play({ kind: 'movie', itemId: ItemId.parse('arrival'), inCatalog: false });

    expect(titlePage(gone)).toBeNull();
  });

  it('is nowhere for an episode the log kept no series for', () => {
    expect(titlePage(play({ kind: 'episode', itemId: ItemId.parse('ep7') }))).toBeNull();
  });
});

describe("a row's kind", () => {
  it('separates a film from everything the log files as television', () => {
    expect([kindKey('movie'), kindKey('tv')]).toEqual(['admin.kindMovie', 'admin.kindTv']);
  });
});
