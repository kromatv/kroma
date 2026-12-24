// @vitest-environment jsdom
import { type InteractiveSearchView, RequestId } from '@kromatv/client/requests';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { scoredRelease } from './release.fixture';
import { useReleaseSearch } from './use-release-search.hook';

const client = {
  requests: { searchReleases: vi.fn(), grab: vi.fn() },
};

vi.mock('@kromatv/module-sdk', () => ({
  useT: () => (key: string) => key,
  useAdminHost: () => ({ client }),
}));

const REQUEST = RequestId.parse('r1');

const VIEW: InteractiveSearchView = { releases: [], indexers: [] };

const RELEASE = scoredRelease({ title: 'Show.S01E01' });

describe('useReleaseSearch', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts with nothing asked and nothing answered', () => {
    const { result } = renderHook(() => useReleaseSearch(REQUEST));
    expect(result.current.state.view).toBeNull();
    expect(result.current.state.scope).toBeNull();
    expect(result.current.state.busy).toBe(false);
  });

  it('remembers the scope its answer belongs to', async () => {
    client.requests.searchReleases.mockResolvedValue(VIEW);
    const { result } = renderHook(() => useReleaseSearch(REQUEST));
    act(() => result.current.run({ scope: 'season', season: 2 }));
    await waitFor(() => expect(result.current.state.view).toEqual(VIEW));
    expect(client.requests.searchReleases).toHaveBeenCalledWith(REQUEST, {
      scope: 'season',
      season: 2,
    });
    expect(result.current.state.scope).toEqual({ scope: 'season', season: 2 });
  });

  it('surfaces a failed sweep, keeping the scope it failed on', async () => {
    client.requests.searchReleases.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useReleaseSearch(REQUEST));
    act(() => result.current.run({ scope: 'all' }));
    await waitFor(() => expect(result.current.state.error).toBe('requests.searchFailed'));
    expect(result.current.state.scope).toEqual({ scope: 'all' });
    expect(result.current.state.busy).toBe(false);
  });

  it('grabs under the scope the results answer, not a newer one', async () => {
    client.requests.searchReleases.mockResolvedValue(VIEW);
    client.requests.grab.mockResolvedValue(undefined);
    const { result } = renderHook(() => useReleaseSearch(REQUEST));
    act(() => result.current.run({ scope: 'episode', season: 1, episode: 1 }));
    await waitFor(() => expect(result.current.state.view).not.toBeNull());

    act(() => result.current.grab(RELEASE));
    await waitFor(() => expect(result.current.state.grabbed).not.toBeNull());
    expect(client.requests.grab).toHaveBeenCalledWith(REQUEST, {
      guid: 'g1',
      indexerId: 'i1',
      scope: 'episode',
      season: 1,
      episode: 1,
    });
    expect(result.current.state.grabbed).toEqual({ title: 'Show.S01E01', error: false });
  });

  it('does nothing on a grab with no search behind it', () => {
    const { result } = renderHook(() => useReleaseSearch(REQUEST));
    act(() => result.current.grab(RELEASE));
    expect(client.requests.grab).not.toHaveBeenCalled();
  });

  it('reports a failed grab in place, without losing the results', async () => {
    client.requests.searchReleases.mockResolvedValue(VIEW);
    client.requests.grab.mockRejectedValue(new Error('no'));
    const { result } = renderHook(() => useReleaseSearch(REQUEST));
    act(() => result.current.run({ scope: 'all' }));
    await waitFor(() => expect(result.current.state.view).not.toBeNull());

    act(() => result.current.grab(RELEASE));
    await waitFor(() => expect(result.current.state.grabbed?.error).toBe(true));
    expect(result.current.state.view).toEqual(VIEW);
    expect(result.current.state.grabbing).toBe(false);
  });

  it('reset clears the last answer', async () => {
    client.requests.searchReleases.mockResolvedValue(VIEW);
    const { result } = renderHook(() => useReleaseSearch(REQUEST));
    act(() => result.current.run({ scope: 'all' }));
    await waitFor(() => expect(result.current.state.view).not.toBeNull());
    act(() => result.current.reset());
    expect(result.current.state.view).toBeNull();
    expect(result.current.state.scope).toBeNull();
  });
});
