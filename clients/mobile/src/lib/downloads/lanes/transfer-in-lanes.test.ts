import type { DownloadLane, PreparedDownload } from '@kromatv/client/media';
import { fakeClient, mediaItem } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { disk, filmOf, laneOf } from './phone-disk.fixture';

const FILM = filmOf(600_000);
const CUT = { lanes: 4, stripe: 1000 };
const WHOLE = 'https://attic/download';

interface Asked {
  id: string;
  url: string;
  destination: string;
  metadata: object;
}

interface Downloader {
  asked: Asked[];
  fails: { error: string; errorCode: number } | null;
}

const downloader: Downloader = { asked: [], fails: null };
vi.doMock('@kesha-antonov/react-native-background-downloader', () => ({
  createDownloadTask: (asked: Asked) => {
    downloader.asked.push(asked);
    return taskFor(asked);
  },
}));
vi.doMock('#mobile/player/caps', () => ({
  canRawDownload: () => false,
  downloadCopyCodecs: () => ['aac'],
  mobileVideoCodecs: () => ['hevc'],
  playsMixedVideo: () => false,
}));
vi.doMock('./cut', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  cutFor: async () => CUT,
}));
vi.doMock('../sidecars', () => ({ fetchSidecars: async () => ({}) }));
vi.doMock('../film-shelf', () => ({ shelve: async (_item: unknown, uri: string) => uri }));
vi.doMock('../cut-short', () => ({ isCutShort: async () => false }));

const { runTransfer, adoptTransfer } = await import('../transfer');
const { TransferInterrupted } = await import('../transfer-hooks');
const { keepPlan, laneFiles, plansLeft } = await import('./lane-files');
const { lanesLeft } = await import('./lanes-left');

type Heard = Record<'done' | 'error', (event: object) => void>;

const carriedBy = (url: string) => (url === WHOLE ? FILM : laneOf(FILM, CUT, Number(url)));

function taskFor({ id, url, destination }: Asked) {
  const heard: Heard = { done: () => undefined, error: () => undefined };
  const task = {
    id,
    state: 'PENDING',
    bytesDownloaded: 0,
    begin: () => undefined,
    progress: () => undefined,
    done: (handler: Heard['done']) => {
      heard.done = handler;
    },
    error: (handler: Heard['error']) => {
      heard.error = handler;
    },
    stop: async () => undefined,
    pause: async () => undefined,
    resume: async () => undefined,
    start: () => {
      if (downloader.fails && url !== WHOLE) {
        heard.error(downloader.fails);
        return;
      }
      disk.files.set(destination, carriedBy(url));
      task.state = 'DONE';
      task.bytesDownloaded = carriedBy(url).length;
      heard.done({ bytesDownloaded: task.bytesDownloaded });
    },
  };
  return task;
}

const made: PreparedDownload = { status: 'ready', bytes: FILM.length };

const client = fakeClient({
  media: {
    downloadUrl: () => WHOLE,
    downloadLaneUrl: (_id: string, _choice: object, { lane }: DownloadLane) => `${lane}`,
    download: { prepare: async () => made, discard: async () => undefined },
    artwork: { posterFor: () => 'poster', backdropFor: () => null },
  },
});

const item = mediaItem('i1', { title: 'Heat' });
const inLanes = { item, audio: null, lanes: true } as const;
const hooks = { onTask: () => true, onProgress: () => undefined };

beforeEach(() => {
  disk.files.clear();
  downloader.asked = [];
  downloader.fails = null;
});

describe('a transfer that several connections may carry', () => {
  it('comes on four of them and is one file on the phone', async () => {
    const entry = await runTransfer(client, inLanes, hooks);

    expect(downloader.asked.map(({ id }) => id)).toEqual(['i1~0', 'i1~1', 'i1~2', 'i1~3']);
    expect(entry.sizeBytes).toBe(FILM.length);
    expect([...disk.files.keys()]).toEqual([entry.fileUri]);
    expect(Buffer.compare(disk.files.get(entry.fileUri) ?? new Uint8Array(), FILM)).toBe(0);
  });

  it('comes on one when the server refuses to cut it, and leaves no lane behind', async () => {
    downloader.fails = { error: 'not found', errorCode: 404 };

    const entry = await runTransfer(client, inLanes, hooks);

    expect(downloader.asked.at(-1)).toMatchObject({ id: 'i1', url: WHOLE });
    expect(downloader.asked.at(-1)?.metadata).not.toHaveProperty('cut');
    expect([...disk.files.keys()]).toEqual([entry.fileUri]);
  });

  it('waits for the network rather than change to one', async () => {
    downloader.fails = { error: 'the network connection was lost', errorCode: -1005 };

    const lost = runTransfer(client, inLanes, hooks);

    await expect(lost).rejects.toBeInstanceOf(TransferInterrupted);
    expect(downloader.asked).toHaveLength(4);
    expect([...disk.files.keys()]).toEqual([]);
  });

  it('comes on one while the account has no part in it', async () => {
    await runTransfer(client, { item, audio: null }, hooks);

    expect(downloader.asked.map(({ url }) => url)).toEqual([WHOLE]);
  });
});

it('is put together after a launch that finds every lane', async () => {
  const fileUri = 'file:///docs/kroma-downloads/i1.mp4';
  const meta = { item, fileUri, raw: false, estimatedTotal: FILM.length, exact: true, cut: CUT };
  await keepPlan(meta);
  for (const [lane, uri] of laneFiles(meta).entries()) {
    disk.files.set(uri, laneOf(FILM, CUT, lane));
  }

  const left = await lanesLeft([]);
  const entries = await Promise.all(left.map((held) => adoptTransfer(client, held, hooks)));

  expect(entries.map(({ sizeBytes }) => sizeBytes)).toEqual([FILM.length]);
  await expect(plansLeft()).resolves.toEqual([]);
});
