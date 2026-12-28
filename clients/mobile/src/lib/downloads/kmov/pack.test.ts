import type { StoryboardManifest } from '@kromatv/client/media';
import { mediaItem } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadEntry } from '../store';

vi.mock('#mobile/lib/phone-folders', () => ({
  listedFolder: 'file:///home/Documents/',
  privateFolder: (name: string) => `file:///home/Library/${name}/`,
}));
vi.mock(
  'expo-file-system',
  async () => (await import('#mobile/lib/offline/fake-folders.fixture')).fakeFolders,
);
vi.mock(
  'expo-file-system/legacy',
  async () => (await import('#mobile/lib/offline/fake-disk.fixture')).fakeFileSystem,
);
vi.mock('../../../../modules/film-file', () => ({ keepsFilmFiles: true, cutFile }));

const { disk } = await import('#mobile/lib/offline/fake-disk.fixture');
const { packAll } = await import('./pack-all');
const { KROMA_BOX, readKmov } = await import('./kmov.fixture');

const FILM = 'ftyp moov mdat, the bytes of the film';
const SPRITE = 'sprite'.repeat(200);
const HEAT = 'file:///home/Documents/Heat%20(1995).kmov';
const SIDE = 'file:///home/Library/kroma-downloads/';

const MANIFEST: StoryboardManifest = {
  url: '/sb.img',
  interval: 10,
  tileW: 160,
  tileH: 90,
  cols: 1,
  rows: 1,
  count: 1,
  duration: 10,
};

const item = mediaItem('heat', { title: 'Heat', year: 1995 });

const entry = (extras: Partial<DownloadEntry> = {}): DownloadEntry => ({
  itemId: 'heat',
  item,
  fileUri: HEAT,
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: FILM.length,
  downloadedAt: '2026-12-01T00:00:00Z',
  posterPath: `${SIDE}heat.poster.img`,
  subs: [{ index: 2, language: 'fr', forced: true, path: `${SIDE}heat.e2.vtt` }],
  ...extras,
});

const withPreviews = (): DownloadEntry =>
  entry({ storyboard: { manifest: MANIFEST, spritePath: `${SIDE}heat.sb.img` } });

function cutFile(uri: string, length: number): Promise<void> {
  disk.files.set(uri, (disk.files.get(uri) ?? '').slice(0, length));
  return Promise.resolve();
}

const packed = () => readKmov(disk.files.get(HEAT) ?? '', FILM.length);

const names = () => packed().map(({ label }) => label.part);

beforeEach(() => {
  disk.files.clear();
  disk.room = Number.POSITIVE_INFINITY;
  disk.files.set(HEAT, FILM);
  disk.files.set(`${SIDE}heat.poster.img`, 'poster');
  disk.files.set(`${SIDE}heat.e2.vtt`, 'WEBVTT');
  disk.files.set(`${SIDE}heat.sb.img`, SPRITE);
});

describe('the file a downloaded film is kept in', () => {
  it('holds the film, then its title, poster, subtitles and previews', async () => {
    await packAll([withPreviews()]);

    expect(disk.files.get(HEAT)?.startsWith(FILM)).toBe(true);
    expect(packed()).toEqual([
      { label: { part: 'title' }, data: JSON.stringify(item) },
      { label: { part: 'poster' }, data: 'poster' },
      {
        label: { part: 'subtitles 2', track: { index: 2, language: 'fr', forced: true } },
        data: 'WEBVTT',
      },
      { label: { part: 'storyboard', manifest: MANIFEST }, data: SPRITE },
    ]);
  });

  it('holds the title alone when the phone kept nothing else of it', async () => {
    await packAll([entry({ posterPath: undefined, subs: undefined })]);

    expect(names()).toEqual(['title']);
  });

  it('is given what came later, after what it holds', async () => {
    await packAll([entry()]);
    const before = disk.files.get(HEAT) ?? '';

    await packAll([withPreviews()]);

    expect(disk.files.get(HEAT)?.startsWith(before)).toBe(true);
    expect(names()).toEqual(['title', 'poster', 'subtitles 2', 'storyboard']);
  });

  it('is not written again when it holds everything', async () => {
    await packAll([withPreviews()]);
    const before = disk.files.get(HEAT);
    disk.room = 0;

    await packAll([withPreviews()]);

    expect(disk.files.get(HEAT)).toBe(before);
  });

  it.each([0, 1, 6, 27, 28, 40, 1000])(
    'loses nothing when the app stops after %i bytes of a part',
    async (room) => {
      disk.room = room;
      await packAll([withPreviews()]);
      const stopped = disk.files.get(HEAT) ?? '';
      disk.room = Number.POSITIVE_INFINITY;

      await packAll([withPreviews()]);

      expect(stopped.startsWith(FILM)).toBe(true);
      expect(disk.files.get(HEAT)?.startsWith(FILM)).toBe(true);
      expect(names()).toEqual(['title', 'poster', 'subtitles 2', 'storyboard']);
    },
  );

  it.each([0, 28])('is completed after a part that says it is %i bytes long', async (size) => {
    disk.files.set(HEAT, `${FILM}\0\0\0${String.fromCharCode(size)}${KROMA_BOX}\0\0\0\0`);

    await packAll([withPreviews()]);

    expect(names()).toEqual(['title', 'poster', 'subtitles 2', 'storyboard']);
  });

  it('does without a part the phone no longer has', async () => {
    disk.files.delete(`${SIDE}heat.e2.vtt`);

    await packAll([withPreviews()]);

    expect(names()).toEqual(['title', 'poster', 'storyboard']);
  });

  it('is left alone when it is longer than the film the phone knows', async () => {
    const longer = `${FILM}, and more of it`;
    disk.files.set(HEAT, longer);

    await packAll([withPreviews()]);

    expect(disk.files.get(HEAT)).toBe(longer);
  });

  it('is left alone when it is shorter than the film the phone knows', async () => {
    disk.files.set(HEAT, 'ftyp');

    await packAll([withPreviews()]);

    expect(disk.files.get(HEAT)).toBe('ftyp');
  });

  it('is not made of a plain video', async () => {
    const plain = 'file:///home/Documents/Heat%20(1995).mp4';
    disk.files.set(plain, FILM);

    await packAll([entry({ fileUri: plain })]);

    expect(disk.files.get(plain)).toBe(FILM);
  });

  it('is completed when another before it is gone', async () => {
    const gone = entry({ itemId: 'gone', fileUri: 'file:///home/Documents/Gone.kmov' });

    await packAll([gone, withPreviews()]);

    expect(names()).toHaveLength(4);
  });
});
