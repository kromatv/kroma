// @vitest-environment jsdom

import type { MediaItem } from '@kromatv/client/media';
import { DownloadedSub } from '@kromatv/client/subtitles';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { markOf } from '#mobile/lib/chosen-tracks';
import { deferred } from '#mobile/lib/deferred.fixture';
import type { DownloadEntry } from '#mobile/lib/downloads';

const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello\n';
const local = vi.hoisted(() => ({ readAsStringAsync: vi.fn() }));
vi.mock('expo-file-system/legacy', () => local);

import { useSubtitles } from './use-subtitles.hook';

const client = fakeClient({
  media: {
    subtitleUrl: (_id, index) => `https://media.test/${index}.vtt`,
    subtitlePicturesUrl: (_id, index, seconds) => `${index}/${seconds}/{nth}`,
    artwork: { resolve: (url) => url ?? null },
  },
  subtitles: { downloaded: async () => [] },
});

const generated = DownloadedSub.parse({
  id: 'sub-1',
  language: 'en',
  label: 'English',
  provider: 'whisper',
  url: 'https://media.test/generated.vtt',
});

const listing = (downloaded: () => Promise<DownloadedSub[]>) =>
  fakeClient({
    media: {
      subtitleUrl: () => 'https://media.test/track.vtt',
      artwork: { resolve: (url) => url ?? null },
    },
    subtitles: { downloaded },
  });

const item = {
  id: 'film',
  subtitles: [
    { language: 'fr', codec: 'hdmv_pgs_subtitle' },
    { language: 'fr', codec: 'subrip', forced: true },
    { language: 'fr', codec: 'subrip' },
  ],
} as MediaItem;

const placed = (track: MediaItem['subtitles'][number], index: number) => ({ ...track, index });

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, text: async () => vtt })),
  );
  local.readAsStringAsync.mockResolvedValue(vtt);
});

describe('subtitle selection on mobile', () => {
  it('prefers full dialogue and preserves source indices after removing image tracks', async () => {
    const { result } = renderHook(() => useSubtitles({ client, item, preferredLanguage: 'fr' }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.active).toBe(2);
    expect(result.current.tracks.map((track) => track.index)).toEqual([1, 2]);
    expect(result.current.tracks[0].forced).toBe(true);
    expect(result.current.tracks[1].nativeSource).toBe('2');
    expect(result.current.cueAt(2)).toBe('Hello');
  });

  it('marks a track unavailable instead of silently showing no subtitles', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, text: async () => 'WEBVTT\n\n' })),
    );
    const { result } = renderHook(() => useSubtitles({ client, item }));
    act(() => result.current.pick(1));
    await waitFor(() => expect(result.current.failed.has(1)).toBe(true));
    expect(result.current.active).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('marks a track over 8 MiB unavailable instead of parsing it', async () => {
    const oversized = vtt + ' '.repeat(8 * 1024 * 1024);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, text: async () => oversized })),
    );

    const { result } = renderHook(() => useSubtitles({ client, item }));
    act(() => result.current.pick(1));

    await waitFor(() => expect(result.current.failed.has(1)).toBe(true));
    expect(result.current.active).toBeNull();
  });

  it('retains offline track titles and forced flags without fetching the server', async () => {
    const offline = {
      subs: [
        { index: 1, language: 'fr', title: 'Forced', forced: true, path: 'file:///forced.vtt' },
        { index: 2, language: 'fr', title: 'SDH', path: 'file:///full.vtt' },
      ],
    } as DownloadEntry;
    const { result } = renderHook(() =>
      useSubtitles({ client, item, offline, preferredLanguage: 'fr' }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.active).toBe(2);
    expect(result.current.tracks[1].title).toBe('SDH');
    expect(fetch).not.toHaveBeenCalled();
    expect(local.readAsStringAsync).toHaveBeenCalledWith('file:///full.vtt');
  });

  it('opens on the track picked before, over the language of the account', async () => {
    const chosen = markOf(item, item.subtitles.map(placed), 1);

    const { result } = renderHook(() =>
      useSubtitles({ client, item, chosen, preferredLanguage: 'fr' }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.active).toBe(1);
  });

  it('waits for the generated track picked before', async () => {
    const listed = deferred<DownloadedSub[]>();
    const chosen = markOf(item, [{ index: 1000, language: 'en', generated: true }], 1000);
    const late = listing(() => listed.promise);
    const { result } = renderHook(() =>
      useSubtitles({ client: late, item, chosen, preferredLanguage: 'fr' }),
    );
    const meanwhile = result.current.active;

    listed.resolve([generated]);

    await waitFor(() => expect(result.current.active).toBe(1000));
    expect(meanwhile).toBeNull();
  });

  it('opens on the language of the account when the generated ones cannot be listed', async () => {
    const chosen = markOf(item, [{ index: 1000, language: 'en', generated: true }], 1000);
    const unlisted = listing(() => Promise.reject(new Error('offline')));

    const { result } = renderHook(() =>
      useSubtitles({ client: unlisted, item, chosen, preferredLanguage: 'fr' }),
    );

    await waitFor(() => expect(result.current.active).toBe(2));
  });

  it('offers the generated tracks once the server lists them', async () => {
    const withGenerated = listing(async () => [generated]);

    const { result } = renderHook(() => useSubtitles({ client: withGenerated, item }));

    await waitFor(() => expect(result.current.tracks).toHaveLength(3));
  });

  it('keeps the tracks of the title when the generated ones cannot be listed', async () => {
    const downloaded = vi.fn(() => Promise.reject(new Error('offline')));
    const unlisted = listing(downloaded);

    const { result } = renderHook(() => useSubtitles({ client: unlisted, item }));

    await waitFor(() => expect(downloaded).toHaveBeenCalledOnce());
    expect(result.current.tracks.map(({ index }) => index)).toEqual([1, 2]);
  });

  it('marks a track the server refuses unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, text: async () => vtt })),
    );

    const { result } = renderHook(() => useSubtitles({ client, item, preferredLanguage: 'fr' }));

    await waitFor(() => expect(result.current.failed.has(2)).toBe(true));
    expect(result.current.active).toBeNull();
  });

  it('hands the pictures of a disc over to be drawn, until they cannot be read', () => {
    const disc = { ...item, subtitles: [{ language: 'fr', codec: 'pgs', pictures: true }] };
    const { result } = renderHook(() =>
      useSubtitles({ client, item: disc, preferredLanguage: 'fr' }),
    );
    expect(result.current.pictures).toMatchObject({ url: '0/60/{nth}', seconds: 60 });
    expect(result.current.loading).toBe(false);

    act(() => result.current.pictures?.onFailed());

    expect(result.current.pictures).toBeNull();
    expect(result.current.failed.has(0)).toBe(true);
  });

  it('says nothing once subtitles are turned off', async () => {
    const { result } = renderHook(() => useSubtitles({ client, item, preferredLanguage: 'fr' }));
    await waitFor(() => expect(result.current.cueAt(2)).toBe('Hello'));

    act(() => result.current.pick(null));

    expect(result.current.active).toBeNull();
    expect(result.current.cueAt(2)).toBe('');
  });

  it('opens on the track of the file, never on a generated one', async () => {
    const offline: DownloadEntry = {
      itemId: 'film',
      item,
      fileUri: 'file:///film.mp4',
      posterUrl: null,
      backdropUrl: null,
      sizeBytes: 1,
      downloadedAt: '2026-01-01T00:00:00Z',
      subs: [
        { index: 1000, language: 'fr', ai: true, path: 'file:///generated.vtt' },
        { index: 2, language: 'fr', path: 'file:///full.vtt' },
      ],
    };

    const { result } = renderHook(() =>
      useSubtitles({ client, item, offline, preferredLanguage: 'fr' }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.active).toBe(2);
  });
});
