import type { DownloadTask } from '@kesha-antonov/react-native-background-downloader';
import { MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeTask } from './drive-task.fixture';
import { movie } from './media-item.fixture';

const trail: string[] = [];
const disk = { size: 5_000_000 };

vi.doMock('expo-file-system/legacy', () => ({
  getInfoAsync: () => Promise.resolve({ exists: true, size: disk.size }),
  deleteAsync: (uri: string) => {
    trail.push(`delete ${uri}`);
    return Promise.resolve();
  },
}));
vi.doMock('@kesha-antonov/react-native-background-downloader', () => ({}));
vi.doMock('./paths', () => ({
  currentPath: (uri: string) => uri,
  ensureDir: () => Promise.resolve(),
  gatherDownloads: () => trail.push('gather'),
  mediaPath: (id: string) => `file:///${id}`,
}));
vi.doMock('./film-shelf', () => ({
  shelve: (item: MediaItem) => Promise.resolve(`file:///listed/${item.id}.mp4`),
}));
vi.doMock('./cut-short', () => ({ isCutShort: () => Promise.resolve(false) }));
vi.doMock('./sidecars', () => ({
  fetchSidecars: () => Promise.resolve({ subs: [], storyboard: null }),
}));
vi.doMock('#mobile/player/caps', () => ({ canRawDownload: () => false }));

const { adoptTransfer } = await import('./transfer');

const CLIENT = fakeClient({
  media: { artwork: { posterFor: () => 'poster', backdropFor: () => null } },
});

const FILM = MediaItem.parse({ ...movie([]), id: 'heat' });

function adopt(state: DownloadTask['state']) {
  const fake = fakeTask(state);
  const meta = {
    item: FILM,
    fileUri: 'file:///heat.mp4',
    raw: false,
    exact: true,
    estimatedTotal: 5_000_000,
  };
  const entry = adoptTransfer(
    CLIENT,
    { task: fake.task, meta },
    {
      onTask: () => trail.push('held') > 0,
      onProgress: (moved) => trail.push(`moved ${moved}`),
      onEnded: (id) => trail.push(`ended ${id}`),
    },
  );
  return { fake, entry };
}

beforeEach(() => {
  trail.length = 0;
  disk.size = 5_000_000;
});

describe('a transfer the platform kept while the app was away', () => {
  it('is indexed at once when it ended', async () => {
    const { entry, fake } = adopt('DONE');

    await expect(entry).resolves.toMatchObject({ itemId: 'heat', sizeBytes: 5_000_000 });
    expect(trail).toEqual(['ended i1', 'gather']);
    expect(fake.calls).toEqual([]);
  });

  it('is followed to its end when it still runs, and never started again', async () => {
    const { entry, fake } = adopt('DOWNLOADING');

    fake.ends();

    await expect(entry).resolves.toMatchObject({ fileUri: 'file:///listed/heat.mp4' });
    expect(trail).toEqual(['held', 'ended i1', 'gather']);
    expect(fake.calls).not.toContain('start');
  });

  it('leaves nothing on the disk when it came back short', async () => {
    disk.size = 1_000_000;

    const { entry } = adopt('DONE');

    await expect(entry).rejects.toThrow('truncated: 1000000 of 5000000 bytes');
    expect(trail).toEqual(['ended i1', 'gather', 'delete file:///heat.mp4']);
  });
});
