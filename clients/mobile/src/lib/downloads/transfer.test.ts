import { fakeClient, mediaItem } from '@kromatv/client/test';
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
  destination: string;
  isAllowedOverMetered: boolean;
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

const folder = vi.hoisted(() => ({ uri: 'file:///docs/' }));
vi.mock('./paths', () => ({
  currentPath: (uri: string) => `${folder.uri}${uri.slice(uri.lastIndexOf('/') + 1)}`,
  ensureDir: async () => undefined,
  mediaPath: (id: string, ext: string) => `${folder.uri}${id}.${ext}`,
}));
vi.mock('./film-shelf', () => ({ shelve: async (_item: unknown, uri: string) => uri }));
const cut = vi.hoisted(() => ({ isCutShort: vi.fn(async (_uri: string, _size: number) => false) }));
vi.mock('./cut-short', () => cut);
vi.mock('./sidecars', () => ({ fetchSidecars: async () => ({ subs: [], storyboard: null }) }));

const caps = vi.hoisted(() => ({ raw: false, mixed: false }));
vi.mock('#mobile/player/caps', () => ({
  canRawDownload: () => caps.raw,
  downloadCopyCodecs: () => ['aac'],
  mobileVideoCodecs: () => ['h264'],
  playsMixedVideo: () => caps.mixed,
}));

import { runTransfer } from './transfer';
import { TransferInterrupted } from './transfer-hooks';
import { prepareAhead, transferMetaOf } from './transfer-order';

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

const item = mediaItem('i1', {
  title: 'Heat',
  files: [{ ...tracks, id: 'f1', size: 4_000_000, probed: true }],
  defaultFileId: 'f1',
});

function clientAnswering(answer: PreparedDownload, onDisk = 0) {
  fs.getInfoAsync.mockResolvedValue({ exists: true, size: onDisk });
  const prepare = vi.fn(async () => answer);
  const discard = vi.fn(async () => undefined);
  const client = fakeClient({
    media: {
      streamUrl: (id) => `stream/${id}`,
      downloadUrl: (id) => `download/${id}`,
      download: { prepare, discard },
      artwork: { posterFor: () => 'poster', backdropFor: () => null },
    },
  });
  return { client, prepare, discard };
}

const hooks = { onTask: () => true, onProgress: () => undefined };

const whole = { item, audio: null };

const dub = (index: number, language: string) => ({
  index,
  codec: 'aac',
  channels: 2,
  language,
  title: null,
  default: index === 1,
  region: null,
});

const dubbed = MediaItem.parse({
  ...item,
  audioTracks: [dub(0, 'fre'), dub(1, 'eng'), dub(2, 'fre')],
});

beforeEach(() => {
  folder.uri = 'file:///docs/';
  cut.isCutShort.mockResolvedValue(false);
  caps.raw = false;
  downloader.ending = { kind: 'done' };
  downloader.created = [];
  downloader.createDownloadTask.mockImplementation(fakeTask);
});

describe('runTransfer', () => {
  it.each([
    ['uses any network', whole, true],
    ['keeps to Wi-Fi for an order that says so', { ...whole, wifiOnly: true as const }, false],
  ])('%s', async (_what, order, metered) => {
    const { client } = clientAnswering({ status: 'ready', bytes: 2_000_000 });
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 2_000_000 });

    await runTransfer(client, order, hooks);

    expect(downloader.created[0]?.isAllowedOverMetered).toBe(metered);
  });

  it('downloads the file the server made ahead and holds it to its exact size', async () => {
    const { client, prepare } = clientAnswering({ status: 'ready', bytes: 2_000_000 }, 2_000_000);

    const entry = await runTransfer(client, whole, hooks);

    expect(prepare).toHaveBeenCalledWith('i1', { copy: ['aac'], video: ['h264'] });
    expect(downloader.created[0]?.url).toBe('download/i1');
    expect(downloader.created[0]?.metadata.estimatedTotal).toBe(2_000_000);
    expect(entry.sizeBytes).toBe(2_000_000);
  });

  it('hands the platform a path it can write to when the folder has a space', async () => {
    const { client } = clientAnswering({ status: 'ready', bytes: 2_000_000 });
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 2_000_000 });
    folder.uri = 'file:///phone/Application%20Support/';

    const entry = await runTransfer(client, whole, hooks);

    expect(downloader.created[0]?.destination).toBe('file:///phone/Application Support/i1.mp4');
    expect(entry.fileUri).toBe('file:///phone/Application%20Support/i1.mp4');
  });

  it('refuses a prepared file that came back short', async () => {
    const { client } = clientAnswering({ status: 'ready', bytes: 2_000_000 }, 1_500_000);

    await expect(runTransfer(client, whole, hooks)).rejects.toThrow('truncated');
  });

  it('takes the streamed remux when the server does not make it ahead', async () => {
    const { client } = clientAnswering({ status: 'stream' }, 1_500_000);

    const entry = await runTransfer(client, whole, hooks);

    expect(downloader.created[0]?.metadata.estimatedTotal).toBe(4_000_000);
    expect(entry.sizeBytes).toBe(1_500_000);
  });

  it('refuses a remux that stopped before its end', async () => {
    const { client } = clientAnswering({ status: 'stream' }, 1_500_000);
    cut.isCutShort.mockResolvedValue(true);

    await expect(runTransfer(client, whole, hooks)).rejects.toThrow('unfinished');
    expect(cut.isCutShort).toHaveBeenCalledWith('file:///docs/i1.mp4', 1_500_000);
  });

  it('does not look for a fragment index in a title fetched as it is', async () => {
    caps.raw = true;
    const { client } = clientAnswering({ status: 'ready', bytes: 1 }, 4_000_000);

    await runTransfer(client, whole, hooks);

    expect(cut.isCutShort).not.toHaveBeenCalled();
  });

  it('fetches a title the phone plays as it is without asking the server to make it', async () => {
    caps.raw = true;
    const { client, prepare } = clientAnswering({ status: 'ready', bytes: 1 }, 4_000_000);

    await runTransfer(client, whole, hooks);

    expect(prepare).not.toHaveBeenCalled();
    expect(downloader.created[0]?.url).toBe('stream/i1');
  });

  it('keeps only the chosen audio tracks, even of a title the phone plays as it is', async () => {
    caps.raw = true;
    const { client, prepare } = clientAnswering(
      {
        status: 'ready',
        bytes: 2_000_000,
        audio: [0, 2],
      },
      2_000_000,
    );

    const entry = await runTransfer(client, { item: dubbed, audio: [2, 0] }, hooks);

    expect(prepare).toHaveBeenCalledWith('i1', { copy: ['aac'], video: ['h264'], audio: [2, 0] });
    expect(downloader.created[0]?.url).toBe('download/i1');
    expect(entry.item.audioTracks.map((track) => [track.index, track.language])).toEqual([
      [0, 'fre'],
      [1, 'fre'],
    ]);
  });

  it('asks for the smaller size, even of a title the phone plays as it is', async () => {
    caps.raw = true;
    const { client, prepare } = clientAnswering({ status: 'stream' }, 1_500_000);

    await runTransfer(client, { item, audio: null, size: 'small' }, hooks);

    expect(prepare).toHaveBeenCalledWith('i1', { copy: ['aac'], video: ['h264'], size: 'small' });
    expect(downloader.created[0]?.url).toBe('download/i1');
    expect(downloader.created[0]?.metadata.estimatedTotal).toBeNull();
  });

  it('takes a smaller download in two formats where the phone plays one', async () => {
    caps.mixed = true;
    const { client, prepare } = clientAnswering({ status: 'stream' }, 1_500_000);

    await runTransfer(client, { item, audio: null, size: 'small' }, hooks);

    const asked = { copy: ['aac'], video: ['h264'], size: 'small', mixed: true };
    expect(prepare).toHaveBeenCalledWith('i1', asked);
    expect(transferMetaOf({ metadata: { ...downloader.created[0]?.metadata } })?.choice).toEqual(
      asked,
    );
  });

  it('never asks for two formats in a film copied as it is', async () => {
    caps.mixed = true;
    const { client, prepare } = clientAnswering({ status: 'stream' }, 1_500_000);

    await runTransfer(client, { item, audio: null }, hooks);

    expect(prepare).toHaveBeenCalledWith('i1', { copy: ['aac'], video: ['h264'] });
  });

  it('says the picture of a smaller download is in AV1', async () => {
    const { client } = clientAnswering({ status: 'ready', bytes: 1_500_000 }, 1_500_000);
    const video = { codec: 'hevc', width: 3840, height: 2160, hdr: false, bitDepth: 10 };

    const entry = await runTransfer(
      client,
      { item: { ...item, video }, audio: null, size: 'small' },
      hooks,
    );

    expect(entry.item.video?.codec).toBe('av1');
  });

  it('takes the picture and the weight the server tells of a download it makes light', async () => {
    const answer = { status: 'preparing', progress: 0, follow: true } as const;
    const { client } = clientAnswering(
      { ...answer, picture: 'hevc', weighs: 1_400_000 },
      1_500_000,
    );
    const video = { codec: 'av1', width: 1920, height: 1080, hdr: false, bitDepth: 10 };

    const entry = await runTransfer(
      client,
      { item: { ...item, video }, audio: null, size: 'small' },
      hooks,
    );

    expect(entry.item.video).toMatchObject({ codec: 'hevc', width: null, height: null });
    expect(downloader.created[0]?.metadata.estimatedTotal).toBe(1_400_000);
  });

  it('lists every track when the server kept them all whatever was asked', async () => {
    const { client } = clientAnswering({ status: 'stream' }, 1_500_000);

    const entry = await runTransfer(client, { item: dubbed, audio: [2, 0] }, hooks);

    expect(entry.item.audioTracks.map((track) => track.index)).toEqual([0, 1, 2]);
  });

  it.each([
    ['iOS', 'service unavailable', 503],
    ['Android', 'java.lang.Exception: HTTP response not valid: 503', 0],
  ])('waits its turn when the server is busy on %s', async (_, error, errorCode) => {
    const { client } = clientAnswering({ status: 'stream' });
    downloader.ending = { kind: 'error', error, errorCode };

    await expect(runTransfer(client, whole, hooks)).rejects.toBeInstanceOf(TransferInterrupted);
  });

  it('fails outright on an answer that is no busy server', async () => {
    const { client } = clientAnswering({ status: 'stream' });
    downloader.ending = { kind: 'error', error: 'not found', errorCode: 404 };

    await expect(runTransfer(client, whole, hooks)).rejects.not.toBeInstanceOf(TransferInterrupted);
  });
});

describe('a transfer that ends', () => {
  it('tells its queue which task ended, so the wake iOS gives it can be held', async () => {
    const { client } = clientAnswering({ status: 'ready', bytes: 2_000_000 }, 2_000_000);
    const onEnded = vi.fn();

    await runTransfer(client, whole, { ...hooks, onEnded });

    expect(onEnded).toHaveBeenCalledWith('i1');
  });
});

describe('the file the server made for a transfer', () => {
  it('goes once the phone has it whole, with the choice it was made for', async () => {
    const { client, discard } = clientAnswering({ status: 'ready', bytes: 2_000_000 });
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 2_000_000 });

    await runTransfer(client, { item: dubbed, audio: [2] }, hooks);

    expect(discard).toHaveBeenCalledWith('i1', { copy: ['aac'], video: ['h264'], audio: [2] });
  });

  it('stays for the next try when the phone does not have it whole', async () => {
    const { client, discard } = clientAnswering({ status: 'ready', bytes: 2_000_000 });
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 1_000_000 });

    await expect(runTransfer(client, whole, hooks)).rejects.toThrow('truncated');

    expect(discard).not.toHaveBeenCalled();
  });

  it('is not asked about for a title the server sent as it is', async () => {
    caps.raw = true;
    const { client, discard } = clientAnswering({ status: 'stream' });
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 4_000_000 });

    await runTransfer(client, whole, hooks);

    expect(discard).not.toHaveBeenCalled();
  });

  it('leaves the download saved on a server that cannot be told', async () => {
    const { client, discard } = clientAnswering({ status: 'ready', bytes: 2_000_000 });
    discard.mockRejectedValue(new Error('not allowed'));
    fs.getInfoAsync.mockResolvedValue({ exists: true, size: 2_000_000 });

    const entry = await runTransfer(client, whole, hooks);

    expect(entry.sizeBytes).toBe(2_000_000);
  });
});

describe('prepareAhead', () => {
  it('asks the server to start making a queued title with the tracks it will keep', () => {
    const { client, prepare } = clientAnswering({ status: 'preparing', progress: null });

    prepareAhead(client, { item: dubbed, audio: [2] });

    expect(prepare).toHaveBeenCalledWith('i1', { copy: ['aac'], video: ['h264'], audio: [2] });
  });

  it('asks nothing for a title the phone fetches as it is', () => {
    caps.raw = true;
    const { client, prepare } = clientAnswering({ status: 'ready', bytes: 1 });

    prepareAhead(client, whole);

    expect(prepare).not.toHaveBeenCalled();
  });

  it('stays quiet when the server cannot be reached', async () => {
    const prepare = vi.fn(async () => {
      throw new TypeError('Network request failed');
    });
    const client = fakeClient({ media: { download: { prepare } } });

    prepareAhead(client, whole);
    await Promise.resolve();

    expect(prepare).toHaveBeenCalledTimes(1);
  });
});

describe('transferMetaOf', () => {
  it('finds a transfer an earlier build started under the folder iOS has since moved', () => {
    const metadata = {
      item,
      raw: false,
      estimatedTotal: null,
      fileUri: 'file:///var/mobile/Containers/Data/Application/OLD/Documents/i1.mp4',
    };

    const meta = transferMetaOf({ metadata });

    expect(meta?.fileUri).toBe('file:///docs/i1.mp4');
  });

  it('knows nothing of a transfer another version started', () => {
    expect(transferMetaOf({ metadata: {} })).toBeNull();
  });
});
