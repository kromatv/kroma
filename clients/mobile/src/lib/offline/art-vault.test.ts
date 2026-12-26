import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArtVault, artFileName } from './art-vault';
import { ART_FOLDER as FOLDER, fakeDisk } from './art-disk.fixture';

const POSTER = 'https://kroma.test/api/images/poster/dune?w=480';
const MB = 1024 * 1024;
const DAY = 24 * 60 * 60 * 1000;
const DUNE = { url: POSTER, file: 'dune', bytes: 40_000, at: 1 };

const urlsIn = (text: string | null) =>
  [...(text ?? '').matchAll(/"url":"([^"]+)"/g)].map(([, url]) => url);

async function drawn(vault: ArtVault, url: string): Promise<void> {
  vault.keep(url);
  await vi.advanceTimersByTimeAsync(2000);
  await vault.settled();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-18T12:00:00Z'));
});

describe('artFileName', () => {
  it('names two addresses apart, and one address the same each time', () => {
    const other = 'https://kroma.test/api/images/poster/dune?w=780';

    expect(artFileName(POSTER)).toBe(artFileName(POSTER));
    expect(artFileName(POSTER)).not.toBe(artFileName(other));
  });
});

describe('ArtVault', () => {
  it('copies a drawn picture out of the image cache a moment later', async () => {
    const { disk, cache, files } = fakeDisk();
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);

    expect(vault.fileOf(POSTER)).toBe(`${FOLDER}${artFileName(POSTER)}`);
    expect([...files.keys()]).toEqual([`${FOLDER}${artFileName(POSTER)}`]);
  });

  it('takes no copy of a picture the image cache does not hold', async () => {
    const vault = new ArtVault(fakeDisk().disk);

    await drawn(vault, POSTER);

    expect(vault.fileOf(POSTER)).toBeNull();
  });

  it('takes no second copy of a picture its index names', async () => {
    const { disk, cache } = fakeDisk([DUNE]);
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);

    expect(vault.fileOf(POSTER)).toBe(`${FOLDER}${DUNE.file}`);
  });

  it('writes its index a moment after a copy', async () => {
    const { disk, cache, index } = fakeDisk();
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);
    await vi.advanceTimersByTimeAsync(3000);

    expect(urlsIn(index.text)).toEqual([POSTER]);
  });

  it('adds a copy to its index without writing the others again', async () => {
    const { disk, cache, index } = fakeDisk([{ ...DUNE, url: 'old', file: 'old' }]);
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);
    await vi.advanceTimersByTimeAsync(3000);

    expect(index.added.map(urlsIn)).toEqual([[POSTER]]);
    expect(urlsIn(index.text)).toEqual(['old', POSTER]);
  });

  it('reads its index back, and deletes the files it does not name', async () => {
    const { disk, files } = fakeDisk([DUNE]);
    files.set(`${FOLDER}index.log`, 100);
    files.set(`${FOLDER}stray`, 40_000);
    const vault = new ArtVault(disk);

    await vault.open();

    expect(vault.fileOf(POSTER)).toBe(`${FOLDER}dune`);
    expect([...files.keys()]).toEqual([`${FOLDER}dune`, `${FOLDER}index.log`]);
  });

  it('forgets a picture whose file is gone, and a line cut short', async () => {
    const { disk, files, index } = fakeDisk([DUNE, { ...DUNE, url: 'gone', file: 'gone' }]);
    files.delete(`${FOLDER}gone`);
    index.text = `${index.text}\n{"url":"torn`;
    const vault = new ArtVault(disk);

    await vault.open();

    expect(vault.fileOf(POSTER)).toBe(`${FOLDER}dune`);
    expect(vault.fileOf('gone')).toBeNull();
    expect(vault.bytes()).toBe(40_000);
  });

  it('writes an index mostly made of replaced lines again, one line a picture', async () => {
    const { disk, index } = fakeDisk([DUNE, { ...DUNE, at: 2 }, { ...DUNE, at: 3 }]);

    await new ArtVault(disk).open();

    expect(index.text).toBe(`\n${JSON.stringify({ ...DUNE, at: 3 })}`);
  });

  it('leaves an index with two lines a picture as it is', async () => {
    const old = { ...DUNE, url: 'old', file: 'old' };
    const { disk, index } = fakeDisk([old, old, DUNE, { ...DUNE, at: 2 }]);
    const before = index.text;

    await new ArtVault(disk).open();

    expect(index.text).toBe(before);
  });

  it('takes nothing from an earlier version once its own index is emptied', async () => {
    const { disk, index } = fakeDisk([], { entries: [DUNE] });
    index.text = '';
    const vault = new ArtVault(disk);

    await vault.open();

    expect(vault.fileOf(POSTER)).toBeNull();
  });

  it('takes over the index an earlier version left', async () => {
    const { disk, files, index } = fakeDisk([], { entries: [DUNE] });
    files.set(`${FOLDER}index.json`, 100);
    const vault = new ArtVault(disk);

    await vault.open();

    expect(vault.fileOf(POSTER)).toBe(`${FOLDER}dune`);
    expect(urlsIn(index.text)).toEqual([POSTER]);
    expect([...files.keys()]).toEqual([`${FOLDER}dune`]);
  });

  it('lets the least recently drawn pictures go past 300 MB', async () => {
    const { disk, cache, files } = fakeDisk([
      { url: 'recent', file: 'recent', bytes: 100 * MB, at: 2 },
      { url: 'old', file: 'old', bytes: 200 * MB, at: 1 },
    ]);
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);

    expect(vault.fileOf('old')).toBeNull();
    expect(vault.fileOf('recent')).not.toBeNull();
    expect(vault.fileOf(POSTER)).not.toBeNull();
    expect(files.has(`${FOLDER}old`)).toBe(false);
  });

  it.each([
    { oldest: 40_000, left: ['next'] },
    { oldest: 39_999, left: [] },
  ])('lets go of just enough when the oldest is $oldest bytes', async ({ oldest, left }) => {
    const { disk, cache } = fakeDisk([
      { url: 'oldest', file: 'oldest', bytes: oldest, at: 1 },
      { url: 'next', file: 'next', bytes: 100 * MB, at: 2 },
      { url: 'last', file: 'last', bytes: 200 * MB - oldest, at: 3 },
    ]);
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);

    expect(['oldest', 'next'].filter((url) => vault.fileOf(url))).toEqual(left);
    expect(vault.fileOf('last')).not.toBeNull();
  });

  it('lets one go a single byte past 300 MB', async () => {
    const { disk, cache } = fakeDisk([
      { url: 'old', file: 'old', bytes: 300 * MB - 39_999, at: 1 },
    ]);
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);

    expect(vault.fileOf('old')).toBeNull();
  });

  it('lets nothing go at 300 MB', async () => {
    const { disk, cache } = fakeDisk([
      { url: 'old', file: 'old', bytes: 300 * MB - 40_000, at: 1 },
    ]);
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);

    expect(vault.fileOf('old')).not.toBeNull();
  });

  it('notes a kept picture drawn again once a day', async () => {
    const { disk, index } = fakeDisk([{ ...DUNE, at: Date.now() - DAY }]);
    const vault = new ArtVault(disk);
    await vault.open();

    vault.keep(POSTER);
    await vi.advanceTimersByTimeAsync(3000);
    const sameDay = [...index.added];
    vault.keep(POSTER);
    vault.keep(POSTER);
    await vi.advanceTimersByTimeAsync(3000);

    expect(sameDay).toEqual([]);
    expect(index.added).toEqual([`\n${JSON.stringify({ ...DUNE, at: Date.now() - 3000 })}`]);
  });

  it('tells its subscribers once the index is read', async () => {
    const vault = new ArtVault(fakeDisk().disk);
    const listener = vi.fn();

    vault.subscribe(listener);
    await vault.open();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('adds up the bytes its copies take', async () => {
    const { disk, cache } = fakeDisk();
    cache.set(POSTER, '/caches/sd/abc');
    cache.set(`${POSTER}&h=1`, '/caches/sd/def');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);
    await drawn(vault, `${POSTER}&h=1`);

    expect(vault.bytes()).toBe(80_000);
  });

  it('deletes every copy and its index when cleared, and tells its subscribers', async () => {
    const { disk, cache, files, index } = fakeDisk();
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);
    await drawn(vault, POSTER);
    const listener = vi.fn();
    vault.subscribe(listener);

    await vault.clear();

    expect(files.size).toBe(0);
    await vi.advanceTimersByTimeAsync(3000);
    expect(index.text).toBe('');
    expect(vault.fileOf(POSTER)).toBeNull();
    expect(vault.bytes()).toBe(0);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
