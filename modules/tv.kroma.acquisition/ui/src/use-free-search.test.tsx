// @vitest-environment jsdom
import { moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FreeTarget } from './free-search-target';
import type { ManualSearchView } from './schemas';
import { useFreeSearch } from './use-free-search.hook';

const EMPTY: ManualSearchView = { releases: [], indexers: [] };

const answeredBy = (name: string): ManualSearchView => ({
  releases: [],
  indexers: [{ id: name, name, found: 1, error: null, elapsedMs: 1 }],
});

function slowSweep() {
  const waiting: ((view: ManualSearchView) => void)[] = [];
  const answer = new Promise<ManualSearchView>((resolve) => waiting.push(resolve));
  const land = () => act(async () => waiting.forEach((settle) => settle(answeredBy('slow'))));
  return { answer, land };
}

function open(target: FreeTarget, season: number | null = null) {
  const search = vi.fn(() => Promise.resolve(EMPTY));
  const { result } = renderHook(
    () => useFreeSearch({ search }, { query: ' Alien: Earth ', target, season }),
    moduleHost(),
  );
  return { result, search };
}

describe('useFreeSearch', () => {
  it('opens on the request it was given', () => {
    const { result } = open('season', 3);

    expect(result.current.asked).toEqual({
      query: ' Alien: Earth ',
      target: 'season',
      season: '3',
      episode: '',
    });
    expect(result.current).toMatchObject({ busy: false, view: null, error: null, ready: true });
  });

  it('is not ready until the target has the numbers it needs', () => {
    const { result } = open('episode');

    act(() => result.current.edit({ season: '1' }));
    expect(result.current.ready).toBe(false);

    act(() => result.current.edit({ episode: '6' }));
    expect(result.current.ready).toBe(true);
  });

  it('sends the words trimmed and only the numbers the target asks for', async () => {
    const { result, search } = open('movie', 2);

    act(() => result.current.run());

    await waitFor(() => expect(result.current.view).toEqual(EMPTY));
    expect(search).toHaveBeenCalledWith({
      query: 'Alien: Earth',
      kind: 'movie',
      season: null,
      episode: null,
    });
  });

  it('refuses to run when the target is incomplete', () => {
    const { result, search } = open('season');

    act(() => result.current.run());

    expect(search).not.toHaveBeenCalled();
    expect(result.current.busy).toBe(false);
  });

  it('is busy until the sweep answers, and keeps what it answered', async () => {
    const { result, search } = open('movie');
    search.mockResolvedValue(answeredBy('T'));

    act(() => result.current.run());

    expect(result.current.busy).toBe(true);
    await waitFor(() => expect(result.current.view).toEqual(answeredBy('T')));
    expect(result.current.busy).toBe(false);
  });

  it('surfaces a failure instead of an empty result', async () => {
    const { result, search } = open('movie');
    search.mockRejectedValue(new Error('nope'));

    act(() => result.current.run());

    await waitFor(() => expect(result.current.error).toBe('requests.searchFailed'));
    expect(result.current).toMatchObject({ view: null, busy: false });
  });

  it('drops the last answer as soon as the next search starts', async () => {
    const { result, search } = open('movie');
    act(() => result.current.run());
    await waitFor(() => expect(result.current.view).toEqual(EMPTY));
    search.mockReturnValue(new Promise(() => undefined));

    act(() => result.current.run());

    expect(result.current).toMatchObject({ view: null, busy: true });
  });

  it('retires the answer to the old question when the target changes', async () => {
    const { result } = open('movie');
    act(() => result.current.run());
    await waitFor(() => expect(result.current.view).toEqual(EMPTY));

    act(() => result.current.pickTarget('season'));

    expect(result.current).toMatchObject({ view: null, busy: false });
    expect(result.current.asked.target).toBe('season');
  });

  it('waits for nothing once the target changes while a search runs', () => {
    const { result, search } = open('movie');
    search.mockReturnValue(new Promise(() => undefined));
    act(() => result.current.run());

    act(() => result.current.pickTarget('season'));

    expect(result.current).toMatchObject({ busy: false, view: null, error: null });
  });

  it('ignores the answer to a target that was changed while it ran', async () => {
    const { result, search } = open('movie');
    const slow = slowSweep();
    search.mockReturnValue(slow.answer);
    act(() => result.current.run());

    act(() => result.current.pickTarget('season'));
    await slow.land();

    expect(result.current.view).toBeNull();
  });

  it('ignores a slow answer that lands after a newer one', async () => {
    const { result, search } = open('movie');
    const slow = slowSweep();
    search.mockReturnValueOnce(slow.answer).mockResolvedValueOnce(answeredBy('second'));
    act(() => result.current.run());
    act(() => result.current.run());
    await waitFor(() => expect(result.current.view).toEqual(answeredBy('second')));

    await slow.land();

    expect(result.current.view).toEqual(answeredBy('second'));
  });
});
