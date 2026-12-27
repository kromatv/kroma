import type { LibraryTitle } from '@kromatv/client/monitoring';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import {
  followRefs,
  libraryColumns,
  pageOf,
  useLibraryBulk,
  useLibraryFilter,
} from '#admin/features/monitoring/library-titles';

const title = (tmdbId: number | null, nextAirDate: string | null = null): LibraryTitle => ({
  kind: 'show',
  tmdbId,
  localId: null,
  title: `Title ${tmdbId ?? 'unmatched'}`,
  year: null,
  posterUrl: null,
  addedAt: null,
  onDisk: 0,
  seasonCount: 1,
  sizeBytes: 0,
  monitored: false,
  monitoredUnits: 0,
  available: 0,
  missing: 0,
  grabbed: 0,
  airStatus: null,
  nextAirDate,
});

describe('the columns a library row has room for', () => {
  it('keeps only the title on a phone', () => {
    expect(libraryColumns('base', [title(1, '2027-01-01')])).toEqual({
      counts: false,
      extras: false,
      airing: false,
      search: false,
    });
  });

  it('adds the counts and the search on a tablet', () => {
    expect(libraryColumns('md', [title(1, '2027-01-01')])).toEqual({
      counts: true,
      extras: false,
      airing: false,
      search: true,
    });
  });

  it('shows the next air date on a wide screen only when a row has one', () => {
    expect(libraryColumns('lg', [title(1)]).airing).toBe(false);
    expect(libraryColumns('lg', [title(1), title(2, '2027-01-01')]).airing).toBe(true);
  });
});

describe('a page of library rows', () => {
  it('is one empty page when there are no rows', () => {
    expect(pageOf([], 1)).toEqual({ pageCount: 1, page: [] });
  });

  it('holds a page past the last within the pages there are', () => {
    const rows = Array.from({ length: 120 }, (_, index) => index);

    const { pageCount, page } = pageOf(rows, 9);

    expect(pageCount).toBe(3);
    expect(page).toEqual(rows.slice(100));
  });
});

describe('the filter of the library', () => {
  it('tells the shell of another view, and keeps everything else itself', () => {
    const onView = vi.fn();
    const { result } = renderHook(() => useLibraryFilter({ view: 'all', onView }));

    act(() => result.current.setFilter({ ...result.current.filter, needle: 'sho' }));
    expect(onView).not.toHaveBeenCalled();
    act(() => result.current.setFilter({ ...result.current.filter, state: 'missing' }));

    expect(onView).toHaveBeenCalledExactlyOnceWith('missing');
    expect(result.current.filter).toMatchObject({ state: 'all', needle: 'sho' });
  });
});

describe('the titles a bulk follow sends', () => {
  it('leaves out a title no provider matched', () => {
    expect(followRefs([title(7), title(null), title(9)])).toEqual([
      { kind: 'show', tmdbId: 7 },
      { kind: 'show', tmdbId: 9 },
    ]);
  });
});

function bulkOn(answers: Readonly<Record<string, unknown>>, heard: string[] = []) {
  const client = answeringClient(answers, heard);
  const said: string[] = [];
  const onDone = vi.fn(() => Promise.resolve());
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ConsoleStage client={client}>{children}</ConsoleStage>
  );
  const chosen = [title(7), title(null), title(9)];
  const { result } = renderHook(
    () => useLibraryBulk({ chosen, say: (text) => said.push(text), onDone }),
    { wrapper },
  );
  return { result, said, onDone };
}

describe('following the picked titles at once', () => {
  it('sends the matched ones with the preset, says so and refreshes', async () => {
    const sent: unknown[] = [];
    const { result, said, onDone } = bulkOn({
      'POST /monitoring/bulk': (body: unknown) => {
        sent.push(body);
        return { monitored: 2, failed: [] };
      },
    });

    act(() => result.current.follow('future'));

    await waitFor(() => expect(result.current.busy).toBe(false));
    expect(sent).toEqual([
      {
        titles: [
          { kind: 'show', tmdbId: 7 },
          { kind: 'show', tmdbId: 9 },
        ],
        preset: 'future',
      },
    ]);
    expect(said).toEqual(['3 titles monitored']);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('unfollows each matched title', async () => {
    const heard: string[] = [];
    const { result, said } = bulkOn(
      { 'DELETE /monitoring/show/7': { ok: true }, 'DELETE /monitoring/show/9': { ok: true } },
      heard,
    );

    act(() => result.current.unfollow());

    await waitFor(() => expect(said).toEqual(['3 titles are no longer followed']));
    expect(heard).toEqual(['DELETE /monitoring/show/7', 'DELETE /monitoring/show/9']);
  });

  it('says the action failed when the server refuses, and does not refresh', async () => {
    const { result, said, onDone } = bulkOn({});

    act(() => result.current.follow(undefined));

    await waitFor(() => expect(result.current.busy).toBe(false));
    expect(said).toEqual(['The action failed']);
    expect(onDone).not.toHaveBeenCalled();
  });
});
