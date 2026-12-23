// @vitest-environment jsdom

import { ItemId, type MediaItem, type SubtitleTrack } from '@kromatv/client/media';
import { DownloadedSub } from '@kromatv/client/subtitles';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSubtitleSelection } from './use-subtitle-selection.hook';

const client = fakeClient({
  subtitles: { downloaded: async () => [] },
  media: {
    subtitleUrl: (id, index) => `/sub/${id}/${index}.vtt`,
    item: () => Promise.reject(new Error('unreachable')),
  },
});

/** Index 1 is a PICTURE sub (PGS): French, but not renderable as text - the
 * preference must skip it and land on the text track at index 2. */
const item = {
  id: 'ep1',
  subtitles: [
    { language: 'eng', codec: 'subrip' },
    { language: 'fra', codec: 'hdmv_pgs_subtitle' },
    { language: 'fre', codec: 'subrip' },
  ],
} as unknown as MediaItem;

// The hook fetches generated subtitles in an effect, and the re-render that
// promise triggers is queued as a macrotask: after vitest tears jsdom down,
// react-dom reaches for `window`, finds nothing, and throws into an already-
// passed test (an uncaught exception, not a failure, but it still fails CI).
// Unmounting cancels the work; the tick lets anything already queued run
// while `window` still exists.
afterEach(() => new Promise((resolve) => setTimeout(resolve, 0)));

const serving = (tracks: SubtitleTrack[]) =>
  fakeClient({
    subtitles: { downloaded: async () => [] },
    media: {
      subtitleUrl: (id, index) => `/sub/${id}/${index}.vtt`,
      item: async (id) => ({ id, subtitles: tracks }) as MediaItem,
    },
  });

const active = (pref?: string | null) => {
  const { result, unmount } = renderHook(() => useSubtitleSelection(client, item, pref));
  const selected = result.current.active;
  unmount();
  return selected;
};

describe('useSubtitleSelection preferred language', () => {
  it('auto-enables the renderable track matching the preference', () => {
    // "fre" on the track, "fr" on the account: both normalize to fr.
    expect(active('fr')).toBe(2);
    expect(active('en')).toBe(0);
  });

  it('leaves subtitles off without a preference, for "off", or with no match', () => {
    expect(active(null)).toBeNull();
    expect(active(undefined)).toBeNull();
    expect(active('off')).toBeNull();
    expect(active('de')).toBeNull();
  });

  it('auto-enables the full track rather than the forced one', () => {
    const forcedFirst = {
      id: 'ep3',
      subtitles: [
        { language: 'fre', codec: 'subrip', forced: true },
        { language: 'fre', codec: 'subrip', title: 'Complets' },
      ],
    } as unknown as MediaItem;

    const { result, unmount } = renderHook(() => useSubtitleSelection(client, forcedFirst, 'fr'));

    expect(result.current.active).toBe(1);
    unmount();
  });
});

describe('useSubtitleSelection subtitle files beside the film', () => {
  it('offers the files the list response it was handed left out', async () => {
    const { result, unmount } = renderHook(() =>
      useSubtitleSelection(
        serving([...item.subtitles, { language: 'nld', codec: 'subrip' }]),
        item,
      ),
    );

    await waitFor(() => expect(result.current.rendered).toHaveLength(3));

    expect(result.current.rendered.map((s) => s.index)).toEqual([0, 2, 3]);
    unmount();
  });

  it('auto-enables a language only a file beside the film carries', async () => {
    const dutch = { id: 'ep4', subtitles: [{ language: 'eng', codec: 'subrip' }] } as MediaItem;

    const { result, unmount } = renderHook(() =>
      useSubtitleSelection(
        serving([...dutch.subtitles, { language: 'nld', codec: 'subrip' }]),
        dutch,
        'nl',
      ),
    );

    await waitFor(() => expect(result.current.active).toBe(1));
    unmount();
  });
});

describe('useSubtitleSelection failed tracks', () => {
  it('drops a failed track from the list and turns subtitles off when it was active', () => {
    const { result, unmount } = renderHook(() => useSubtitleSelection(client, item, 'fr'));

    act(() => result.current.drop(2));

    expect(result.current.active).toBeNull();
    expect(result.current.rendered.map((s) => s.index)).toEqual([0]);
    unmount();
  });

  it('forgets the failures once another item plays in place', () => {
    const next = { ...item, id: ItemId.parse('ep2') };
    const { result, rerender, unmount } = renderHook(
      ({ current }) => useSubtitleSelection(client, current, null),
      { initialProps: { current: item } },
    );

    act(() => result.current.drop(0));
    rerender({ current: next });

    expect(result.current.rendered.map((s) => s.index)).toEqual([0, 2]);
    unmount();
  });
});

const generated = (id: string, language: string) =>
  DownloadedSub.parse({
    id,
    language,
    label: `${language} (AI)`,
    provider: 'whisper',
    url: `/api/subs/${id}.vtt`,
  });

const generating = (downloaded: (id: string) => Promise<DownloadedSub[]>) =>
  fakeClient({
    subtitles: { downloaded },
    media: {
      subtitleUrl: (id, index) => `/sub/${id}/${index}.vtt`,
      item: () => Promise.reject(new Error('unreachable')),
      artwork: {
        resolve: (url) => (url === '/api/subs/s2.vtt' ? null : `http://kroma.test${url}`),
      },
    },
  });

describe('useSubtitleSelection generated tracks', () => {
  it('lists them after the tracks of the film, never under the same index', async () => {
    const twice = generating(async () => [generated('s1', 'de'), generated('s2', 'es')]);
    const { result, unmount } = renderHook(() => useSubtitleSelection(twice, item));

    await waitFor(() => expect(result.current.rendered).toHaveLength(4));

    expect(result.current.options).toEqual([null, 0, 2, 1000, 1001]);
    expect(result.current.rendered.slice(2)).toEqual([
      {
        index: 1000,
        language: 'de',
        url: 'http://kroma.test/api/subs/s1.vtt',
        label: 'de (AI)',
        subId: 's1',
        ai: true,
      },
      {
        index: 1001,
        language: 'es',
        url: '/api/subs/s2.vtt',
        label: 'es (AI)',
        subId: 's2',
        ai: true,
      },
    ]);
    unmount();
  });

  it('never turns one on for the preferred language', async () => {
    const german = generating(async () => [generated('s1', 'de')]);
    const { result, unmount } = renderHook(() => useSubtitleSelection(german, item, 'de'));

    await waitFor(() => expect(result.current.rendered).toHaveLength(3));

    expect(result.current.active).toBeNull();
    unmount();
  });

  it('asks for them again once a new one is ready', async () => {
    const downloaded = vi.fn(async () => [generated('s1', 'de')]);
    downloaded.mockResolvedValueOnce([]);
    const { result, unmount } = renderHook(() =>
      useSubtitleSelection(generating(downloaded), item),
    );
    await waitFor(() => expect(downloaded).toHaveBeenCalled());

    act(() => result.current.reload());

    await waitFor(() => expect(result.current.options).toContain(1000));
    unmount();
  });

  it('ignores the list of a title that is no longer the one playing', async () => {
    const answers = new Map<string, (subs: DownloadedSub[]) => void>();
    const slow = generating((id) => new Promise((resolve) => answers.set(id, resolve)));
    const { result, rerender, unmount } = renderHook(
      ({ current }) => useSubtitleSelection(slow, current),
      { initialProps: { current: item } },
    );
    rerender({ current: { ...item, id: ItemId.parse('ep2') } });

    await act(async () => answers.get('ep1')?.([generated('s1', 'de')]));

    expect(result.current.options).toEqual([null, 0, 2]);
    unmount();
  });
});

describe('useSubtitleSelection when another title plays in place', () => {
  it('takes the generated tracks of the first one off the list, even when the server is away', async () => {
    const leaving = generating((id) =>
      id === 'ep1' ? Promise.resolve([generated('s1', 'de')]) : Promise.reject(new Error('down')),
    );
    const { result, rerender, unmount } = renderHook(
      ({ current }) => useSubtitleSelection(leaving, current),
      { initialProps: { current: item } },
    );
    await waitFor(() => expect(result.current.options).toContain(1000));

    rerender({ current: { ...item, id: ItemId.parse('ep2') } });

    expect(result.current.options).toEqual([null, 0, 2]);
    unmount();
  });
});

describe('useSubtitleSelection picking', () => {
  it('shows the track picked, and none once subtitles are turned off', () => {
    const { result, unmount } = renderHook(() => useSubtitleSelection(client, item));

    act(() => result.current.pick(2));
    expect(result.current.active).toBe(2);
    act(() => result.current.pick(null));

    expect(result.current.active).toBeNull();
    unmount();
  });

  it('keeps the track that shows when another one fails', () => {
    const { result, unmount } = renderHook(() => useSubtitleSelection(client, item, 'fr'));

    act(() => result.current.drop(0));

    expect(result.current.active).toBe(2);
    unmount();
  });

  it('counts the failures of one title together', () => {
    const { result, unmount } = renderHook(() => useSubtitleSelection(client, item));

    act(() => result.current.drop(0));
    act(() => result.current.drop(2));

    expect(result.current.rendered).toEqual([]);
    unmount();
  });

  it('keeps the choice of the viewer when the tracks load again', () => {
    const { result, rerender, unmount } = renderHook(
      ({ language }) => useSubtitleSelection(client, item, language),
      { initialProps: { language: 'fr' } },
    );
    act(() => result.current.pick(0));

    rerender({ language: 'de' });

    expect(result.current.active).toBe(0);
    unmount();
  });
});
