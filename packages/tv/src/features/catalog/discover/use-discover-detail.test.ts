// @vitest-environment jsdom
import { type DiscoverDetail, DiscoverEntry } from '@kromatv/client/discovery';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { detail, client } = vi.hoisted(() => {
  const lookup = vi.fn<(kind: 'movie' | 'tv', tmdbId: number) => Promise<DiscoverDetail>>();
  return { detail: lookup, client: { discovery: { detail: lookup } } };
});

vi.mock('#tv/shared/navigation/router', () => ({ useClient: () => client }));

import { drawnEntry, useDiscoverDetail } from './use-discover-detail.hook';

const noop = () => undefined;

const fiche = (tmdbId: number) =>
  ({ kind: 'movie', tmdbId, title: 'Sintel' }) as unknown as DiscoverDetail;

beforeEach(() => {
  detail.mockReset();
});

describe('useDiscoverDetail', () => {
  it('asks the provider under the id the api spells the kind with', async () => {
    detail.mockResolvedValue(fiche(45_745));

    const { result } = renderHook(() => useDiscoverDetail('show', 1399));

    await waitFor(() => expect(result.current.state).toBe('read'));
    expect(detail).toHaveBeenCalledWith('tv', 1399);
  });

  it('reads as nothing yet before the provider answers', () => {
    detail.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useDiscoverDetail('movie', 45_745));

    expect(result.current).toEqual({ state: 'reading' });
  });

  it('hands the fiche over once the provider answers', async () => {
    const read = fiche(45_745);
    detail.mockResolvedValue(read);

    const { result } = renderHook(() => useDiscoverDetail('movie', 45_745));

    await waitFor(() => expect(result.current).toEqual({ state: 'read', detail: read }));
  });

  it('refuses the fiche when the provider cannot be reached', async () => {
    detail.mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => useDiscoverDetail('movie', 45_745));

    await waitFor(() => expect(result.current).toEqual({ state: 'refused' }));
  });

  it('shows the second title reading rather than the first title it still holds', async () => {
    detail.mockResolvedValue(fiche(45_745));
    const { result, rerender } = renderHook(({ id }) => useDiscoverDetail('movie', id), {
      initialProps: { id: 45_745 },
    });
    await waitFor(() => expect(result.current.state).toBe('read'));

    detail.mockReturnValue(new Promise(() => {}));
    rerender({ id: 603 });

    expect(result.current).toEqual({ state: 'reading' });
  });

  it('drops an answer that lands after the viewer moved on', async () => {
    let answer: (read: DiscoverDetail) => void = noop;
    detail.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const second = fiche(603);
    const { result, rerender } = renderHook(({ id }) => useDiscoverDetail('movie', id), {
      initialProps: { id: 45_745 },
    });

    detail.mockResolvedValue(second);
    rerender({ id: 603 });
    answer(fiche(45_745));

    await waitFor(() => expect(result.current).toEqual({ state: 'read', detail: second }));
  });
});

describe('the title a discover page draws', () => {
  const opened = DiscoverEntry.parse({
    kind: 'movie',
    tmdbId: 45_745,
    title: 'Sintel',
    year: 2010,
    posterUrl: 'https://image.tmdb.test/w185/sintel.jpg',
    backdropUrl: 'https://image.tmdb.test/w300/sintel.jpg',
    overview: null,
    rating: null,
    inLibrary: false,
    localId: null,
    requestId: null,
    requestStatus: null,
    requestProgress: null,
  });

  it('is the entry it was opened with until the server has read the title', () => {
    expect(drawnEntry({ state: 'reading' }, opened)).toBe(opened);
    expect(drawnEntry({ state: 'refused' }, opened)).toBe(opened);
  });

  it('is the server read once it is in', () => {
    const read = fiche(45_745);

    expect(drawnEntry({ state: 'read', detail: read }, opened)).toBe(read);
  });
});
