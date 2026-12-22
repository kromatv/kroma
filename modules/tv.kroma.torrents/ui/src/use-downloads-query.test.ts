// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDownloadsQuery } from './use-downloads-query.hook';

function wait(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('what the queue is asked for', () => {
  it('starts on the first page and stays the same query when nothing is typed', () => {
    const { result } = renderHook(() => useDownloadsQuery());
    const { query } = result.current;

    wait(1000);

    expect(query).toEqual({ page: 1 });
    expect(result.current.query).toBe(query);
  });

  it('takes the words once they settle, back on the first page', () => {
    const { result } = renderHook(() => useDownloadsQuery());
    act(() => result.current.setQuery({ page: 3, sort: 'added' }));

    act(() => result.current.setSearch('du'));
    wait(349);
    act(() => result.current.setSearch('dune'));
    wait(349);
    const early = result.current.query;
    wait(1);

    expect(result.current.search).toBe('dune');
    expect(early).toEqual({ page: 3, sort: 'added' });
    expect(result.current.query).toEqual({ page: 1, sort: 'added', q: 'dune' });
  });

  it('stays on its page when the words settle on what was already asked', () => {
    const { result } = renderHook(() => useDownloadsQuery());
    act(() => result.current.setSearch('dune'));
    wait(350);
    act(() => result.current.setQuery((current) => ({ ...current, page: 2 })));

    act(() => result.current.setSearch('dun'));
    act(() => result.current.setSearch('dune'));
    wait(350);

    expect(result.current.query).toEqual({ page: 2, q: 'dune' });
  });

  it('stays on its page when a word is typed and deleted after a search was cleared', () => {
    const { result } = renderHook(() => useDownloadsQuery());
    act(() => result.current.setSearch('dune'));
    wait(350);
    act(() => result.current.setSearch(''));
    wait(350);
    act(() => result.current.setQuery((current) => ({ ...current, page: 2 })));

    act(() => result.current.setSearch('d'));
    act(() => result.current.setSearch(''));
    wait(350);

    expect(result.current.query).toEqual({ page: 2 });
  });
});
