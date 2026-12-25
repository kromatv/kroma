// @vitest-environment jsdom

import type { StoryboardManifest } from '@kromatv/client/media';
import { fakeClient, mediaItem } from '@kromatv/client/test';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const MANIFEST: StoryboardManifest = {
  url: '/sb/itm_1.jpg',
  count: 10,
  interval: 10,
  duration: 100,
  cols: 5,
  rows: 2,
  tileW: 160,
  tileH: 90,
};

const storyboard = vi.fn(async () => null);
const client = fakeClient({ media: { storyboard } });

vi.mock('#mobile/lib/session', () => ({ useClient: () => client }));

const { useScrubTiles } = await import('./use-scrub-tiles.hook');

type Source = Parameters<typeof useScrubTiles>[0];

const item = mediaItem('itm_1');

const tiles = (local: Partial<Source>) =>
  renderHook(() => useScrubTiles({ item, localUri: undefined, ...local })).result.current;

beforeEach(() => {
  storyboard.mockClear();
});

describe('the pictures of the scrub bar', () => {
  it('come from the server for a title it plays', () => {
    tiles({});

    expect(storyboard).toHaveBeenCalledExactlyOnceWith('itm_1');
  });

  it('come from the download, as wide as the preview', () => {
    const offline: Source['offline'] = {
      itemId: item.id,
      item,
      fileUri: 'file:///film.mp4',
      posterUrl: null,
      backdropUrl: null,
      sizeBytes: 1024,
      downloadedAt: '2026-01-01T00:00:00Z',
      storyboard: { manifest: MANIFEST, spritePath: 'file:///sb.img' },
    };

    const tileFor = tiles({ localUri: 'file:///film.mp4', offline });

    expect(tileFor(0)).toMatchObject({ sheet: 'file:///sb.img', width: 148 });
    expect(storyboard).not.toHaveBeenCalled();
  });

  it('are none for a download that kept none, without asking the server', () => {
    const tileFor = tiles({ localUri: 'file:///film.mp4' });

    expect(tileFor(0)).toBeNull();
    expect(storyboard).not.toHaveBeenCalled();
  });
});
