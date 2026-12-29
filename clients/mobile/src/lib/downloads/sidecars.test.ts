import type { KromaClient } from '@kromatv/client';
import { type User, UserId } from '@kromatv/client/accounts';
import type { MediaItem, StoryboardManifest } from '@kromatv/client/media';
import { type DownloadedSub, SubtitleId } from '@kromatv/client/subtitles';
import { fakeClient, metadata } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const takeSmallFile = vi.hoisted(() =>
  vi.fn(
    async (_url: string, _path: string): Promise<{ status: number; mimeType: string | null }> => ({
      status: 200,
      mimeType: 'image/webp',
    }),
  ),
);
const phone = vi.hoisted(() => ({ plays: false }));
vi.mock('./small-file', () => ({ takeSmallFile }));
// ./store reads `documentDirectory` as it loads.
vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///data/',
  makeDirectoryAsync: vi.fn(async () => undefined),
  getInfoAsync: vi.fn(async () => ({ exists: false })),
  readAsStringAsync: vi.fn(async () => '[]'),
  writeAsStringAsync: vi.fn(async () => undefined),
  deleteAsync: vi.fn(async () => undefined),
}));

vi.mock('../../../modules/film-file', () => ({
  get keepsFilmFiles() {
    return phone.plays;
  },
}));

vi.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-GB' }] }));

import { fetchSidecars } from './sidecars';

const item = (codecs: string[]): MediaItem =>
  ({
    id: 'itm_1',
    subtitles: codecs.map((codec, i) => ({ codec, language: `l${i}` })),
  }) as MediaItem;

const heat = (): MediaItem => ({
  ...item([]),
  metadata: metadata({ posterUrl: '/api/images/p.webp' }),
});

const ANA: User = {
  id: UserId.parse('ana'),
  username: 'Ana',
  email: 'ana@kroma.test',
  permissions: [],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
};

type Media = KromaClient['media'];

interface ServerStub {
  me?: Partial<User>;
  downloaded?: KromaClient['subtitles']['downloaded'];
  storyboard?: Media['storyboard'];
  resolve?: Media['artwork']['resolve'];
}

function client(over: ServerStub = {}): KromaClient {
  return fakeClient({
    media: {
      subtitleUrl: (id, index) => `https://kroma.test/sub/${id}/${index}`,
      subtitlePicturesUrl: (id, index, seconds) =>
        `https://kroma.test/drawn/${id}/${index}/${seconds}/{nth}`,
      storyboard: over.storyboard ?? (async () => null),
      artwork: {
        resolve: over.resolve ?? ((url) => url ?? null),
        posterFor: (title) => title.metadata?.posterUrl ?? `/api/items/${title.id}/poster`,
      },
    },
    subtitles: { downloaded: over.downloaded ?? (async () => []) },
    accounts: { me: async () => ({ user: { ...ANA, ...over.me } }) },
  });
}

const generatedSub = (url: string, over: Partial<DownloadedSub> = {}): DownloadedSub => ({
  id: SubtitleId.parse('sub_1'),
  language: 'en',
  label: 'English',
  provider: 'whisper',
  url,
  ...over,
});

const sheetManifest = (over: Partial<StoryboardManifest> = {}): StoryboardManifest => ({
  url: '/sb/itm_1.jpg',
  interval: 10,
  tileW: 160,
  tileH: 90,
  cols: 10,
  rows: 10,
  count: 100,
  duration: 1000,
  ...over,
});

beforeEach(() => {
  takeSmallFile.mockResolvedValue({ status: 200, mimeType: 'image/webp' });
  phone.plays = false;
});

describe('embedded subtitle tracks', () => {
  it('takes the text ones offline, keeping their track index', async () => {
    const { subs } = await fetchSidecars(client(), item(['subrip', 'ass']));
    expect(subs.map((s) => s.index)).toEqual([0, 1]);
    expect(subs[0]?.path).toContain('itm_1');
    expect(subs[0]?.path).toMatch(/\.e0\.vtt$/);
  });

  it('skips image subtitles a server does not give the pictures of', async () => {
    const { subs } = await fetchSidecars(client(), item(['hdmv_pgs_subtitle', 'dvd_subtitle']));
    expect(subs).toEqual([]);
    expect(takeSmallFile).not.toHaveBeenCalled();
  });

  it('keeps the ORIGINAL index when an earlier track is skipped', async () => {
    const { subs } = await fetchSidecars(client(), item(['hdmv_pgs_subtitle', 'subrip']));
    expect(subs).toHaveLength(1);
    expect(subs[0]?.index).toBe(1);
  });

  it('carries the language through', async () => {
    const { subs } = await fetchSidecars(client(), item(['subrip']));
    expect(subs[0]?.language).toBe('l0');
  });

  it('keeps the tracks it CAN fetch when one fails', async () => {
    takeSmallFile.mockImplementation(async (_url: string, path: string) => {
      if (path.endsWith('e0.vtt')) {
        throw new Error('404');
      }
      return { status: 200, mimeType: 'text/vtt' };
    });
    const { subs } = await fetchSidecars(client(), item(['subrip', 'subrip']));
    expect(subs.map((s) => s.index)).toEqual([1]);
  });

  it('survives every track failing', async () => {
    takeSmallFile.mockRejectedValue(new Error('offline'));
    const { subs } = await fetchSidecars(client(), item(['subrip', 'ass']));
    expect(subs).toEqual([]);
  });
});

const disc = (...languages: string[]): MediaItem => ({
  ...item([]),
  subtitles: languages.map((language) => ({ codec: 'pgs', language, pictures: true })),
});

describe('the subtitles of a disc', () => {
  it('are taken as one file of the whole film', async () => {
    const { subs } = await fetchSidecars(client(), disc('fre'));

    const [track] = subs;
    expect(track).toMatchObject({ index: 0, language: 'fre', pictures: 21_600 });
    expect(takeSmallFile).toHaveBeenCalledWith(
      'https://kroma.test/drawn/itm_1/0/21600/0',
      track?.path,
    );
  });

  it('are taken in the languages of the viewer alone', async () => {
    const me = { subtitleLanguage: 'fr', audioLanguage: 'en', language: 'it' };

    const { subs } = await fetchSidecars(client({ me }), disc('ger', 'fre', 'eng', 'spa', 'fre'));

    expect(subs.map(({ index }) => index)).toEqual([1, 2, 4]);
  });

  it('are taken in the language of the phone for an account that names none', async () => {
    const { subs } = await fetchSidecars(client({ me: {} }), disc('ger', 'eng', 'spa'));

    expect(subs.map(({ language }) => language)).toEqual(['eng']);
  });

  it('are taken in their first language when none is one of the viewer', async () => {
    const { subs } = await fetchSidecars(client({ me: { language: 'fr' } }), disc('ger', 'spa'));

    expect(subs.map(({ language }) => language)).toEqual(['ger']);
  });

  it('are left out when the server answers that it cannot give them', async () => {
    takeSmallFile.mockResolvedValue({ status: 404, mimeType: 'application/json' });

    const { subs } = await fetchSidecars(client(), disc('fre'));

    expect(subs).toEqual([]);
  });
});

describe('server-generated subtitles', () => {
  it('takes them offline, marked as AI and labelled', async () => {
    const { subs } = await fetchSidecars(
      client({
        downloaded: async () => [generatedSub('/gen/0.vtt', { label: 'English (AI)' })],
      }),
      item([]),
    );
    expect(subs[0]).toMatchObject({ language: 'en', label: 'English (AI)', ai: true });
  });

  it('offsets their index past any embedded track', async () => {
    const { subs } = await fetchSidecars(
      client({
        downloaded: async () => [
          generatedSub('/gen/0.vtt'),
          generatedSub('/gen/1.vtt', { language: 'fr' }),
        ],
      }),
      item(['subrip', 'ass']),
    );
    expect(subs.map((s) => s.index)).toEqual([0, 1, 1000, 1001]);
    expect(new Set(subs.map((s) => s.index)).size).toBe(subs.length);
  });

  it('resolves a relative url against the server', async () => {
    const resolve = vi.fn<Media['artwork']['resolve']>((url) => `https://kroma.test${url}`);
    await fetchSidecars(
      client({
        resolve,
        downloaded: async () => [generatedSub('/gen/0.vtt')],
      }),
      item([]),
    );
    expect(takeSmallFile).toHaveBeenCalledWith(
      'https://kroma.test/gen/0.vtt',
      expect.stringContaining('itm_1'),
    );
  });

  it('falls back to the raw url when nothing resolves it', async () => {
    await fetchSidecars(
      client({
        resolve: () => null,
        downloaded: async () => [generatedSub('https://cdn.test/g.vtt')],
      }),
      item([]),
    );
    expect(takeSmallFile).toHaveBeenCalledWith('https://cdn.test/g.vtt', expect.any(String));
  });

  it('keeps the embedded tracks when the generated list cannot be fetched', async () => {
    const { subs } = await fetchSidecars(
      client({
        downloaded: async () => {
          throw new Error('offline');
        },
      }),
      item(['subrip']),
    );
    expect(subs.map((s) => s.index)).toEqual([0]);
  });
});

describe('the storyboard', () => {
  it('takes the sprite offline with its manifest', async () => {
    const manifest = sheetManifest();
    const { storyboard } = await fetchSidecars(
      client({ storyboard: async () => manifest }),
      item([]),
    );
    expect(storyboard?.manifest).toBe(manifest);
    expect(storyboard?.spritePath).toMatch(/itm_1\.sb\.img$/);
  });

  it('takes nothing when the server has none', async () => {
    const { storyboard } = await fetchSidecars(client({ storyboard: async () => null }), item([]));
    expect(storyboard).toBeUndefined();
    expect(takeSmallFile).not.toHaveBeenCalled();
  });

  it('takes nothing while the server is still building one', async () => {
    const { storyboard } = await fetchSidecars(
      client({ storyboard: async () => 'pending' }),
      item([]),
    );
    expect(storyboard).toBeUndefined();
    expect(takeSmallFile).not.toHaveBeenCalled();
  });

  it('falls back to the raw sprite url when nothing resolves it', async () => {
    await fetchSidecars(
      client({
        resolve: () => null,
        storyboard: async () => sheetManifest({ url: 'https://cdn.test/sb.jpg' }),
      }),
      item([]),
    );
    expect(takeSmallFile).toHaveBeenCalledWith('https://cdn.test/sb.jpg', expect.any(String));
  });

  it('gives up quietly when the sprite cannot be fetched', async () => {
    takeSmallFile.mockRejectedValue(new Error('offline'));
    const { storyboard } = await fetchSidecars(
      client({ storyboard: async () => sheetManifest({ url: '/sb.jpg' }) }),
      item([]),
    );
    expect(storyboard).toBeUndefined();
  });
});

describe('the poster', () => {
  it('is taken offline for the .kmov', async () => {
    phone.plays = true;

    const { posterPath } = await fetchSidecars(client(), heat());

    expect(posterPath).toMatch(/itm_1\.poster\.img$/);
    expect(takeSmallFile).toHaveBeenCalledExactlyOnceWith('/api/images/p.webp', posterPath);
  });

  it('is the picture beside the film for a title without metadata', async () => {
    phone.plays = true;

    const { posterPath } = await fetchSidecars(client(), item([]));

    expect(posterPath).toMatch(/itm_1\.poster\.img$/);
    expect(takeSmallFile).toHaveBeenCalledExactlyOnceWith('/api/items/itm_1/poster', posterPath);
  });

  it('is kept when the server does not say what kind of picture it is', async () => {
    phone.plays = true;
    takeSmallFile.mockResolvedValue({ status: 200, mimeType: null });

    const { posterPath } = await fetchSidecars(client(), heat());

    expect(posterPath).toMatch(/itm_1\.poster\.img$/);
  });

  it('is nothing for a title whose poster the server had to draw', async () => {
    phone.plays = true;
    takeSmallFile.mockResolvedValue({ status: 200, mimeType: 'image/svg+xml; charset=utf-8' });

    const { posterPath } = await fetchSidecars(client(), item([]));

    expect(posterPath).toBeUndefined();
  });

  it('is nothing when the server answers with an error', async () => {
    phone.plays = true;
    takeSmallFile.mockResolvedValue({ status: 404, mimeType: 'application/json' });

    const { posterPath } = await fetchSidecars(client(), heat());

    expect(posterPath).toBeUndefined();
  });

  it('is nothing out of the server’s reach', async () => {
    phone.plays = true;
    takeSmallFile.mockRejectedValue(new Error('offline'));

    const { posterPath } = await fetchSidecars(client(), heat());

    expect(posterPath).toBeUndefined();
  });

  it('is not asked for on a phone that keeps no .kmov', async () => {
    await fetchSidecars(client(), heat());

    expect(takeSmallFile).not.toHaveBeenCalled();
  });
});

describe('the three together', () => {
  it('never throws, whatever the server does', async () => {
    takeSmallFile.mockRejectedValue(new Error('offline'));
    await expect(
      fetchSidecars(
        client({
          downloaded: async () => {
            throw new Error('500');
          },
          storyboard: async () => {
            throw new Error('500');
          },
        }),
        item(['subrip']),
      ),
    ).resolves.toEqual({ subs: [], storyboard: undefined });
  });

  it('fetches subtitles and the storyboard concurrently', async () => {
    let subsStarted = false;
    let storyboardStartedBeforeSubsFinished = false;
    const { subs, storyboard } = await fetchSidecars(
      client({
        downloaded: async () => {
          subsStarted = true;
          await new Promise((r) => setTimeout(r, 5));
          return [];
        },
        storyboard: async () => {
          storyboardStartedBeforeSubsFinished = subsStarted;
          return null;
        },
      }),
      item([]),
    );
    expect(storyboardStartedBeforeSubsFinished).toBe(true);
    expect(subs).toEqual([]);
    expect(storyboard).toBeUndefined();
  });
});
