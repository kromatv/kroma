import { fakeClient } from '@kromatv/client/test';
import { MediaItem, type PreparedDownload } from '@kromatv/client/media';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fs = vi.hoisted(() => ({
  getInfoAsync: vi.fn(async () => ({ exists: true, size: 0 })),
  deleteAsync: vi.fn(async () => undefined),
}));
vi.mock('expo-file-system/legacy', () => fs);

type Listener = (event: Record<string, unknown>) => void;

type Ending = { kind: 'done' } | { kind: 'error'; error: string; errorCode: number };
interface Created {
  url: string;
  metadata: { estimatedTotal: number | null };
}

interface DownloaderState {
  ending: Ending;
  created: Created[];
}

const downloader = vi.hoisted(() => {
  const state: DownloaderState = { ending: { kind: 'done' }, created: [] };
  return Object.assign(state, {
    createDownloadTask: vi.fn(),
    completeHandler: vi.fn(async () => undefined),
  });
});
vi.mock('@kesha-antonov/react-native-background-downloader', () => downloader);

vi.mock('./store', () => ({
  ensureDir: async () => undefined,
  mediaPath: (id: string, ext: string) => `file:///docs/${id}.${ext}`,
}));
vi.mock('./sidecars', () => ({ fetchSidecars: async () => ({ subs: [], storyboard: null }) }));

const caps = vi.hoisted(() => ({ raw: false }));
vi.mock('#mobile/player/caps', () => ({
  canRawDownload: () => caps.raw,
  downloadCopyCodecs: () => ['aac'],
  mobileVideoCodecs: () => ['h264'],
}));

import { runTransfer } from './transfer';
import { TransferInterrupted } from './transfer-hooks';

function fakeTask(config: Created) {
  downloader.created.push(config);
  const on: Record<string, Listener> = {};
  return {
    id: 'i1',
    state: 'PENDING',
    begin: (fn: Listener) => {
      on.begin = fn;
    },
    progress: (fn: Listener) => {
      on.progress = fn;
    },
    done: (fn: Listener) => {
      on.done = fn;
    },
    error: (fn: Listener) => {
      on.error = fn;
    },
    start: () => {
      on.begin?.({ headers: { 'Content-Type': 'video/mp4' } });
      const end = downloader.ending;
      if (end.kind === 'done') {
        on.done?.({});
      } else {
        on.error?.({ error: end.error, errorCode: end.errorCode });
      }
    },
    stop: vi.fn(async () => undefined),
    pause: vi.fn(async () => undefined),
    resume: vi.fn(async () => undefined),
  };
}

const tracks = {
  container: 'mkv',
  durationMs: null,
  relPath: null,
  video: null,
  audio: null,
  audioTracks: [],
  subtitles: [],
};

const item = MediaItem.parse({
  ...tracks,
  id: 'i1',
  title: 'Heat',
  kind: 'movie',
  year: null,
  library: 'lib',
  addedAt: '2026-01-01T00:00:00Z',
  metadata: null,
  showId: null,
  showTitle: null,
  season: null,
  episode: null,
  episodeEnd: null,
  episodeTitle: null,
  files: [{ ...tracks, id: 'f1', size: 4_000_000, probed: true }],
  defaultFileId: 'f1',
});

function clientAnswering(answer: PreparedDownload) {
  const prepare = vi.fn(async () => answer);
  const client = fakeClient({
    media: {
      streamUrl: (id) => `stream/${id}`,
      downloadUrl: (id) => `download/${id}`,
      download: { prepare },
      artwork: { posterFor: () => 'poster', backdropFor: () => null },
    },
  });
  return { client, prepare };
}

const hooks = { onTask: () => true, onProgress: () => undefined };

beforeEach(() => {
  caps.raw = false;
  downloader.ending = { kind: 'done' };
  downloader.created = [];
  downloader.createDownloadTask.mockImplementation(fakeTask);
});

describe('runTransfer', () => {
  it('downloads the file the server made ahead and holds it to its exact size', async () => {
    const { client, prepare } = clientAnswering({ status: 'ready', bytes: 2_000_000 });
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 2_000_000 });

    const entry = await runTransfer(client, item, hooks);

    expect(prepare).toHaveBeenCalledWith('i1', ['aac'], ['h264']);
    expect(downloader.created[0]?.url).toBe('download/i1');
    expect(downloader.created[0]?.metadata.estimatedTotal).toBe(2_000_000);
    expect(entry.sizeBytes).toBe(2_000_000);
  });

  it('refuses a prepared file that came back short', async () => {
    const { client } = clientAnswering({ status: 'ready', bytes: 2_000_000 });
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 1_500_000 });

    await expect(runTransfer(client, item, hooks)).rejects.toThrow('truncated');
  });

  it('takes the streamed remux when the server does not make it ahead', async () => {
    const { client } = clientAnswering({ status: 'stream' });
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 1_500_000 });

    const entry = await runTransfer(client, item, hooks);

    expect(downloader.created[0]?.metadata.estimatedTotal).toBe(4_000_000);
    expect(entry.sizeBytes).toBe(1_500_000);
  });

  it('fetches a title the phone plays as it is without asking the server to make it', async () => {
    caps.raw = true;
    const { client, prepare } = clientAnswering({ status: 'ready', bytes: 1 });
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 4_000_000 });

    await runTransfer(client, item, hooks);

    expect(prepare).not.toHaveBeenCalled();
    expect(downloader.created[0]?.url).toBe('stream/i1');
  });

  it.each([
    ['iOS', 'service unavailable', 503],
    ['Android', 'java.lang.Exception: HTTP response not valid: 503', 0],
  ])('waits its turn when the server is busy on %s', async (_, error, errorCode) => {
    const { client } = clientAnswering({ status: 'stream' });
    downloader.ending = { kind: 'error', error, errorCode };

    await expect(runTransfer(client, item, hooks)).rejects.toBeInstanceOf(TransferInterrupted);
  });

  it('fails outright on an answer that is no busy server', async () => {
    const { client } = clientAnswering({ status: 'stream' });
    downloader.ending = { kind: 'error', error: 'not found', errorCode: 404 };

    await expect(runTransfer(client, item, hooks)).rejects.not.toBeInstanceOf(TransferInterrupted);
  });
});
