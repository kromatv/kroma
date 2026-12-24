// @vitest-environment jsdom
import { IndexerId, type ScoredReleaseView } from '@kromatv/client/requests';
import { moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useTitleSearch } from './use-title-search.hook';

const VIEW = { releases: [], indexers: [] };

function release(): ScoredReleaseView {
  return {
    title: 'Show.S02E05.MULTi.VFF.1080p.WEB-DL-GRP',
    guid: 'g1',
    protocol: 'torrent',
    indexerId: IndexerId.parse('i1'),
    indexerName: 'T',
    sizeBytes: null,
    seeders: null,
    leechers: null,
    publishedAt: null,
    target: 'episode',
    season: 2,
    episodes: [5],
    score: 400,
    breakdown: [],
    rejected: null,
    flags: [],
    grabbable: true,
    upgrade: true,
    detailsUrl: null,
    formats: [],
  };
}

describe('useTitleSearch', () => {
  it('asks the title route under this module tag for the scope', async () => {
    const host = moduleHost({ 'POST /acquisition/titles/show/1399/search': VIEW });

    const { result } = renderHook(() => useTitleSearch('show', 1399), host);
    act(() => result.current.run({ scope: 'episode', season: 2, episode: 5 }));

    await waitFor(() => expect(result.current.state.view).toEqual(VIEW));
    expect(host.requests).toEqual([
      {
        route: 'POST /acquisition/titles/show/1399/search',
        body: { scope: { kind: 'episode', season: 2, episode: 5 } },
      },
    ]);
  });

  it('grabs under the scope the results answer', async () => {
    const host = moduleHost({
      'POST /acquisition/titles/movie/603/search': VIEW,
      'POST /acquisition/titles/movie/603/grab': { id: 'd1' },
    });

    const { result } = renderHook(() => useTitleSearch('movie', 603), host);
    act(() => result.current.run({ scope: 'movie' }));
    await waitFor(() => expect(result.current.state.view).not.toBeNull());
    act(() => result.current.grab(release()));

    await waitFor(() => expect(result.current.state.grabbed).not.toBeNull());
    expect(host.requests).toContainEqual({
      route: 'POST /acquisition/titles/movie/603/grab',
      body: { scope: { kind: 'movie' }, guid: 'g1', indexerId: 'i1' },
    });
  });

  it('keeps the scope a failed sweep was aimed at', async () => {
    const host = moduleHost({ 'POST /acquisition/titles/show/1399/search': new Error() });

    const { result } = renderHook(() => useTitleSearch('show', 1399), host);
    act(() => result.current.run({ scope: 'all' }));

    await waitFor(() => expect(result.current.state.error).toBe('requests.searchFailed'));
    expect(result.current.state.scope).toEqual({ scope: 'all' });
  });
});
