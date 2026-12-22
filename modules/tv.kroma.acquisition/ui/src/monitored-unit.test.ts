import { describe, expect, it, vi } from 'vitest';
import { type Monitored, monitoredName, monitoredScope, monitoredUnits } from './monitored-unit';
import { ledgerEpisode } from './request-ledger.fixture';

const shogun = (over: Partial<Monitored> = {}): Monitored => ({
  kind: 'show',
  tmdbId: 126308,
  title: 'Shogun',
  season: null,
  episode: null,
  ...over,
});

const t = (key: string, vars?: object) => `${key} ${JSON.stringify(vars)}`;

const FILM = shogun({ kind: 'movie', season: 1, episode: 7 });

describe('monitoredScope', () => {
  it.each([
    [{ scope: 'movie' }, FILM],
    [{ scope: 'all' }, shogun()],
    [{ scope: 'season', season: 0 }, shogun({ season: 0 })],
    [{ scope: 'episode', season: 1, episode: 0 }, shogun({ season: 1, episode: 0 })],
  ])('is %o', (scope, unit) => {
    expect(monitoredScope(unit)).toEqual(scope);
  });
});

describe('monitoredUnits', () => {
  const seasonLedger = vi.fn((_: number, season: number) =>
    Promise.resolve({ season, episodes: [ledgerEpisode(1), ledgerEpisode(2)] }),
  );
  const read = (unit: Monitored) => monitoredUnits(unit, seasonLedger);

  it('names none for a film or a whole show', async () => {
    expect(await read(FILM)).toEqual([]);
    expect(await read(shogun())).toEqual([]);
    expect(seasonLedger).not.toHaveBeenCalled();
  });

  it('is the one episode of an episode', async () => {
    expect(await read(shogun({ season: 1, episode: 7 }))).toEqual([{ season: 1, episode: 7 }]);
  });

  it('is every episode the ledger of a season holds', async () => {
    expect(await read(shogun({ season: 2 }))).toEqual([
      { season: 2, episode: 1 },
      { season: 2, episode: 2 },
    ]);
    expect(seasonLedger).toHaveBeenCalledWith(126308, 2);
  });
});

describe('monitoredName', () => {
  it('is the title of a show, then what of it', () => {
    expect(monitoredName(t, shogun())).toBe('Shogun');
    expect(monitoredName(t, shogun({ season: 2 }))).toBe('Shogun acq.seasonNumber {"season":2}');
    expect(monitoredName(t, shogun({ season: 2, episode: 7 }))).toBe('Shogun S02E07');
  });
});
