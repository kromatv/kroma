// @vitest-environment jsdom

import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type GrabTarget, UNSETTLED_TARGET } from './grab-target';
import { aRelease } from './manual-grab.fixture';
import { settle } from './module-stage.fixture';
import { useIndexerSearch } from './use-indexer-search.hook';

const SEARCH = 'POST /acquisition/search';

function sweep(scope: Partial<GrabTarget>, answers: Answers = {}) {
  const host = moduleHost(answers);
  const { result } = renderHook(() => useIndexerSearch({ ...UNSETTLED_TARGET, ...scope }), host);
  const search = async (words: string) => {
    act(() => result.current.setQuery(words));
    act(() => result.current.onSearch());
    await settle();
  };
  return { host, result, search };
}

describe('sweeping the indexers', () => {
  it.each([
    [
      { kind: 'movie', season: '2', episode: '3' },
      { kind: 'movie', season: null, episode: null },
    ],
    [
      { kind: 'season', season: '2', episode: '3' },
      { kind: 'season', season: 2, episode: null },
    ],
    [
      { kind: 'episode', season: '2', episode: '3' },
      { kind: 'episode', season: 2, episode: 3 },
    ],
    [{ kind: 'episode' }, { kind: 'episode', season: null, episode: null }],
  ] as const)('scopes %o to what the grab is for', async (scope, expected) => {
    const { host, search } = sweep(scope);

    await search(' dune ');

    expect(host.requests).toEqual([{ route: SEARCH, body: { query: 'dune', ...expected } }]);
  });

  it('asks nothing for blanks', async () => {
    const { host, search } = sweep({});

    await search('  ');

    expect(host.requests).toEqual([]);
  });

  it('keeps the releases, and names each indexer that failed', async () => {
    const report = { found: 0, elapsedMs: 1 };
    const { result, search } = sweep(
      {},
      {
        [SEARCH]: {
          releases: [aRelease()],
          indexers: [
            { ...report, id: 'a', name: 'YTS', error: null },
            { ...report, id: 'b', name: 'Nyaa', error: '403' },
            { ...report, id: 'c', name: 'TPB', error: 'timeout' },
          ],
        },
      },
    );

    await search('dune');

    expect(result.current.results).toEqual([aRelease()]);
    expect(result.current.searchErr).toBe('Nyaa: 403 · TPB: timeout');
    expect(result.current.searching).toBe(false);
  });

  it('says nothing failed when every indexer answered', async () => {
    const { result, search } = sweep(
      {},
      {
        [SEARCH]: {
          releases: [],
          indexers: [{ id: 'a', name: 'YTS', found: 0, elapsedMs: 1, error: null }],
        },
      },
    );

    await search('dune');

    expect(result.current.searchErr).toBeNull();
    expect(result.current.results).toEqual([]);
  });

  it('says why the whole sweep failed', async () => {
    const { result, search } = sweep({}, { [SEARCH]: new Error('no indexer') });

    await search('dune');

    expect(result.current.searchErr).toBe('no indexer');
    expect(result.current.results).toBeNull();
  });
});
