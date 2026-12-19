import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArtVault, artFileName } from './art-vault';
import { ART_FOLDER as FOLDER, fakeDisk } from './art-disk.fixture';

const POSTER = 'https://kroma.test/api/images/poster/dune?w=480';
const MB = 1024 * 1024;

async function drawn(vault: ArtVault, url: string): Promise<void> {
  vault.keep(url);
  await vi.advanceTimersByTimeAsync(2000);
  await vault.settled();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-18T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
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

  it('writes its index a moment after a copy', async () => {
    const { disk, cache, index } = fakeDisk();
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);
    await vi.advanceTimersByTimeAsync(3000);

    expect(index.kept?.entries.map((entry) => entry.url)).toEqual([POSTER]);
  });

  it('reads its index back, and deletes the files it does not name', async () => {
    const file = artFileName(POSTER);
    const { disk, files } = fakeDisk({
      entries: [{ url: POSTER, file, bytes: 40_000, at: 0 }],
    });
    files.set(`${FOLDER}${file}`, 40_000);
    files.set(`${FOLDER}stray`, 40_000);
    const vault = new ArtVault(disk);

    await vault.open();

    expect(vault.fileOf(POSTER)).toBe(`${FOLDER}${file}`);
    expect([...files.keys()]).toEqual([`${FOLDER}${file}`]);
  });

  it('lets the least recently drawn pictures go past 300 MB', async () => {
    const { disk, cache } = fakeDisk({
      entries: [
        { url: 'old', file: 'old', bytes: 200 * MB, at: 1 },
        { url: 'recent', file: 'recent', bytes: 100 * MB, at: 2 },
      ],
    });
    cache.set(POSTER, '/caches/sd/abc');
    const vault = new ArtVault(disk);

    await drawn(vault, POSTER);

    expect(vault.fileOf('old')).toBeNull();
    expect(vault.fileOf('recent')).not.toBeNull();
    expect(vault.fileOf(POSTER)).not.toBeNull();
  });

  it('marks a kept picture drawn again as recent', async () => {
    const { disk, index } = fakeDisk({
      entries: [{ url: POSTER, file: 'dune', bytes: 40_000, at: 1 }],
    });
    const vault = new ArtVault(disk);
    await vault.open();

    vault.keep(POSTER);
    await vi.advanceTimersByTimeAsync(3000);

    expect(index.kept?.entries[0]?.at).toBe(Date.now() - 3000);
  });

  it('tells its subscribers once the index is read', async () => {
    const vault = new ArtVault(fakeDisk().disk);
    const listener = vi.fn();
    const before = vault.snapshot();

    vault.subscribe(listener);
    await vault.open();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(vault.snapshot()).not.toBe(before);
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
    expect(index.kept).toEqual({ entries: [] });
    expect(vault.fileOf(POSTER)).toBeNull();
    expect(vault.bytes()).toBe(0);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
