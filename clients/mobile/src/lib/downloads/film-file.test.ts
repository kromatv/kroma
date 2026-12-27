import type { MediaItem } from '@kromatv/client/media';
import { mediaItem } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadEntry } from './store';

const forgetVideo = vi.hoisted(() => vi.fn());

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
vi.mock('../../../modules/film-file', () => ({ keepsFilmFiles: true, forgetVideo }));

const { disk, fakeFileSystem: fs } = await import('#mobile/lib/offline/fake-disk.fixture');
const { shelve } = await import('./film-shelf');
const { DIR } = await import('./paths');
const { deleteEntryFiles, readIndex, sweepOrphans } = await import('./store');

const LISTED = 'file:///home/Documents/';
const PLAIN = `${LISTED}Heat%20(1995).mp4`;
const KMOV = `${LISTED}Heat%20(1995).kmov`;

const HEAT = mediaItem('heat', { title: 'Heat', year: 1995 });
const REMAKE = mediaItem('heat2', { title: 'HEAT', year: 1995 });

const entry = (item: MediaItem, fileUri: string, movedFrom?: string): DownloadEntry => ({
  itemId: item.id,
  item,
  fileUri,
  ...(movedFrom ? { movedFrom } : null),
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 4,
  downloadedAt: '2026-12-01T00:00:00Z',
});

const films = () =>
  Object.fromEntries([...disk.files].filter(([path]) => /\.(mp4|mov|mkv|kmov)$/.test(path)));

function indexed(...entries: DownloadEntry[]) {
  disk.files.set(`${DIR}index.json`, JSON.stringify(entries));
}

const index = (): DownloadEntry[] => JSON.parse(disk.files.get(`${DIR}index.json`) ?? '[]');

beforeEach(() => {
  disk.files.clear();
  disk.locked = false;
});

describe('the videos an earlier build downloaded', () => {
  it.each([
    ['listed under their titles', PLAIN, PLAIN],
    ['kept out of sight', `${DIR}heat.mp4`, `${DIR}heat.mp4`],
    ['listed in its index and not moved yet', PLAIN, `${DIR}heat.mp4`],
  ])('become .kmov files: %s', async (_, fileUri, really) => {
    disk.files.set(really, 'film');
    indexed(entry(HEAT, fileUri));

    const read = await readIndex();

    expect(read).toEqual([entry(HEAT, KMOV)]);
    expect(films()).toEqual({ [KMOV]: 'film' });
    expect(index()).toEqual([entry(HEAT, KMOV)]);
  });

  it('keep a name each when they had one with two extensions', async () => {
    const other = `${LISTED}HEAT%20(1995).mov`;
    disk.files.set(PLAIN, 'film');
    disk.files.set(other, 'remake');
    indexed(entry(HEAT, PLAIN), entry(REMAKE, other));

    await readIndex();

    expect(films()).toEqual({ [KMOV]: 'film', [`${LISTED}HEAT%20(1995)%202.kmov`]: 'remake' });
  });

  it('are found again when the app stopped between the index and the move', async () => {
    disk.files.set(PLAIN, 'film');
    indexed(entry(HEAT, KMOV, PLAIN));

    const read = await readIndex();

    expect(read).toEqual([entry(HEAT, KMOV)]);
    expect(films()).toEqual({ [KMOV]: 'film' });
  });

  it('are found again when the app stopped after the move', async () => {
    disk.files.set(KMOV, 'film');
    indexed(entry(HEAT, KMOV, PLAIN));

    const read = await readIndex();

    expect(read).toEqual([entry(HEAT, KMOV)]);
    expect(index()).toEqual([entry(HEAT, KMOV)]);
  });

  it('are the same for two reads at once', async () => {
    disk.files.set(PLAIN, 'film');
    indexed(entry(HEAT, PLAIN));

    const [one, other] = await Promise.all([readIndex(), readIndex()]);

    expect(one).toEqual([entry(HEAT, KMOV)]);
    expect(other).toEqual(one);
    expect(films()).toEqual({ [KMOV]: 'film' });
  });

  it('stay as they are while they cannot be moved', async () => {
    disk.files.set(PLAIN, 'film');
    indexed(entry(HEAT, PLAIN));
    disk.locked = true;

    const read = await readIndex();

    expect(read).toEqual([entry(HEAT, PLAIN)]);
    expect(films()).toEqual({ [PLAIN]: 'film' });
  });

  it('stay as they are when their new names cannot be written down', async () => {
    disk.files.set(PLAIN, 'film');
    indexed(entry(HEAT, PLAIN));
    fs.writeAsStringAsync.mockRejectedValueOnce(new Error('disk full'));

    const read = await readIndex();

    expect(read).toEqual([entry(HEAT, PLAIN)]);
    expect(films()).toEqual({ [PLAIN]: 'film' });
  });

  it('leave a file of the person’s own at their new name alone', async () => {
    disk.files.set(PLAIN, 'film');
    disk.files.set(KMOV, 'their own');
    indexed(entry(HEAT, PLAIN));

    const read = await readIndex();

    expect(read).toEqual([entry(HEAT, PLAIN)]);
    expect(films()).toEqual({ [PLAIN]: 'film', [KMOV]: 'their own' });
  });

  it('are gone when the person deleted them', async () => {
    indexed(entry(HEAT, PLAIN));

    await expect(readIndex()).resolves.toEqual([]);
  });

  it('are not swept while they still wait to be moved', async () => {
    disk.files.set(`${DIR}heat.mp4`, 'film');

    await sweepOrphans([entry(HEAT, KMOV, `${DIR}heat.mp4`)]);

    expect(films()).toEqual({ [`${DIR}heat.mp4`]: 'film' });
  });
});

describe('a video just downloaded', () => {
  it.each([
    ['mp4', 'kmov'],
    ['mov', 'kmov'],
    ['mkv', 'mkv'],
  ])('is listed under its title, from .%s to .%s', async (ext, listed) => {
    disk.files.set(`${DIR}heat.${ext}`, 'film');

    const uri = await shelve(HEAT, `${DIR}heat.${ext}`);

    expect(uri).toBe(`${LISTED}Heat%20(1995).${listed}`);
    expect(films()).toEqual({ [uri]: 'film' });
  });
});

describe('the files of a download made before the app’s folder moved', () => {
  it('are read under this launch’s folders', async () => {
    const OLD = 'file:///before/Library/kroma-downloads/';
    disk.files.set(`${DIR}heat.mp4`, 'film');
    indexed({
      ...entry(HEAT, 'file:///before/Documents/Heat%20(1995).kmov', `${OLD}heat.mp4`),
      posterPath: `${OLD}heat.poster.img`,
    });

    const read = await readIndex();

    expect(read).toEqual([{ ...entry(HEAT, KMOV), posterPath: `${DIR}heat.poster.img` }]);
    expect(films()).toEqual({ [KMOV]: 'film' });
  });
});

describe('a .kmov deleted in the app', () => {
  it('leaves nothing under the name it was played by', async () => {
    disk.files.set(KMOV, 'film');

    await deleteEntryFiles(entry(HEAT, KMOV));

    expect(films()).toEqual({});
    expect(forgetVideo).toHaveBeenCalledExactlyOnceWith(KMOV);
  });
});
