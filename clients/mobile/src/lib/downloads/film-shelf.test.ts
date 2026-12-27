import { type MediaItem } from '@kromatv/client/media';
import { mediaItem } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadEntry } from './store';

const HOME = 'file:///var/mobile/Containers/Data/Application/NEW/';
const LISTED = `${HOME}Documents/`;
const APP = `${HOME}Library/Application%20Support/`;
const BEFORE = 'file:///var/mobile/Containers/Data/Application/OLD/Documents/kroma-downloads/';

vi.mock('#mobile/lib/phone-folders', () => ({
  listedFolder: 'file:///var/mobile/Containers/Data/Application/NEW/Documents/',
  privateFolder: (name: string) =>
    `file:///var/mobile/Containers/Data/Application/NEW/Library/Application%20Support/${name}/`,
}));
vi.mock(
  'expo-file-system',
  async () => (await import('#mobile/lib/offline/fake-folders.fixture')).fakeFolders,
);
vi.mock(
  'expo-file-system/legacy',
  async () => (await import('#mobile/lib/offline/fake-disk.fixture')).fakeFileSystem,
);

const { disk, fakeFileSystem: fs } = await import('#mobile/lib/offline/fake-disk.fixture');
const { shelve } = await import('./film-shelf');
const { DIR, currentPath } = await import('./paths');
const { deletedOutside, readIndex, sweepOrphans, writeIndex } = await import('./store');

const HEAT = mediaItem('heat', { title: 'Heat', year: 1995 });
const REMAKE = mediaItem('heat2', { title: 'HEAT', year: 1995 });
const AMELIE = mediaItem('amelie', { title: 'Amélie', year: 2001 });

const AMELIE_FILE = `${LISTED}Am%C3%A9lie%20(2001).mp4`;

const entry = (item: MediaItem, fileUri: string): DownloadEntry => ({
  itemId: item.id,
  item,
  fileUri,
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 4,
  downloadedAt: '2026-12-01T00:00:00Z',
});

const uris = (entries: DownloadEntry[]) => entries.map(({ fileUri }) => fileUri);

const films = () => [...disk.files.keys()].filter((path) => path.endsWith('.mp4')).sort();

function indexed(...entries: DownloadEntry[]) {
  disk.files.set(`${DIR}index.json`, JSON.stringify(entries));
}

beforeEach(() => {
  disk.files.clear();
  disk.locked = false;
});

describe('the downloads of an earlier build', () => {
  it('go under their titles where the iPhone lists them', async () => {
    disk.files.set(`${DIR}heat.mp4`, 'film');
    disk.files.set(`${DIR}amelie.mp4`, 'film');
    indexed(entry(HEAT, `${BEFORE}heat.mp4`), entry(AMELIE, `${BEFORE}amelie.mp4`));

    const read = await readIndex();

    expect(uris(read)).toEqual([`${LISTED}Heat%20(1995).mp4`, AMELIE_FILE]);
    expect(films()).toEqual([AMELIE_FILE, `${LISTED}Heat%20(1995).mp4`]);
    await expect(readIndex()).resolves.toEqual(read);
  });

  it('keep a name each when two are called the same', async () => {
    disk.files.set(`${DIR}heat.mp4`, 'film');
    disk.files.set(`${DIR}heat2.mp4`, 'remake');
    indexed(entry(HEAT, `${BEFORE}heat.mp4`), entry(REMAKE, `${BEFORE}heat2.mp4`));

    await readIndex();

    expect(disk.files.get(`${LISTED}Heat%20(1995).mp4`)).toBe('film');
    expect(disk.files.get(`${LISTED}HEAT%20(1995)%202.mp4`)).toBe('remake');
  });

  it('are found again when the app stopped between the index and the move', async () => {
    disk.files.set(`${DIR}heat.mp4`, 'film');
    indexed(entry(HEAT, `${LISTED}Heat%20(1995).mp4`));

    const read = await readIndex();

    expect(uris(read)).toEqual([`${LISTED}Heat%20(1995).mp4`]);
    expect(films()).toEqual([`${LISTED}Heat%20(1995).mp4`]);
  });

  it('are the same for two reads at once', async () => {
    disk.files.set(`${DIR}heat.mp4`, 'film');
    indexed(entry(HEAT, `${BEFORE}heat.mp4`));

    const [one, other] = await Promise.all([readIndex(), readIndex()]);

    expect(uris(one)).toEqual([`${LISTED}Heat%20(1995).mp4`]);
    expect(other).toEqual(one);
    expect(films()).toEqual([`${LISTED}Heat%20(1995).mp4`]);
  });

  it('stay playable where they are when they cannot be moved', async () => {
    disk.files.set(`${DIR}heat.mp4`, 'film');
    indexed(entry(HEAT, `${BEFORE}heat.mp4`));
    disk.locked = true;

    const read = await readIndex();

    expect(uris(read)).toEqual([`${DIR}heat.mp4`]);
  });

  it('stay where they are when their new names cannot be written down', async () => {
    disk.files.set(`${DIR}heat.mp4`, 'film');
    indexed(entry(HEAT, `${BEFORE}heat.mp4`));
    fs.writeAsStringAsync.mockRejectedValueOnce(new Error('disk full'));

    const read = await readIndex();

    expect(uris(read)).toEqual([`${DIR}heat.mp4`]);
    expect(films()).toEqual([`${DIR}heat.mp4`]);
  });

  it('are not swept before they are moved', async () => {
    disk.files.set(`${DIR}heat.mp4`, 'film');
    disk.files.set(`${DIR}stray.mp4`, 'film');

    await sweepOrphans([entry(HEAT, `${LISTED}Heat%20(1995).mp4`)]);

    expect(films()).toEqual([`${DIR}heat.mp4`]);
  });
});

describe('a video just downloaded', () => {
  it('goes under its title where the iPhone lists it', async () => {
    disk.files.set(`${DIR}amelie.mp4`, 'film');

    const uri = await shelve(AMELIE, `${DIR}amelie.mp4`);

    expect(uri).toBe(AMELIE_FILE);
    expect(films()).toEqual([AMELIE_FILE]);
  });

  it('takes the place of no other file', async () => {
    disk.files.set(`${DIR}amelie.mp4`, 'film');
    disk.files.set(AMELIE_FILE, 'their own');

    const uri = await shelve(AMELIE, `${DIR}amelie.mp4`);

    expect(uri).toBe(`${LISTED}Am%C3%A9lie%20(2001)%202.mp4`);
    expect(disk.files.get(AMELIE_FILE)).toBe('their own');
  });
});

describe('a video the person deletes in Settings', () => {
  it('is told apart from the ones still there', async () => {
    disk.files.set(AMELIE_FILE, 'film');
    const entries = [entry(HEAT, `${LISTED}Heat%20(1995).mp4`), entry(AMELIE, AMELIE_FILE)];

    await expect(deletedOutside(entries)).resolves.toEqual(['heat']);
  });

  it('is no longer among the downloads at the next launch', async () => {
    disk.files.set(AMELIE_FILE, 'film');
    await writeIndex([entry(HEAT, `${LISTED}Heat%20(1995).mp4`), entry(AMELIE, AMELIE_FILE)]);

    const read = await readIndex();

    expect(uris(read)).toEqual([AMELIE_FILE]);
  });
});

describe('a path an earlier launch stored', () => {
  it.each([
    [`${BEFORE}heat.e0.vtt`, `${APP}kroma-downloads/heat.e0.vtt`],
    ['file:///var/mobile/OLD/Documents/Heat%20(1995).mp4', `${LISTED}Heat%20(1995).mp4`],
  ])('is read under this launch’s folders: %s', (stored, now) => {
    expect(currentPath(stored)).toBe(now);
  });
});
