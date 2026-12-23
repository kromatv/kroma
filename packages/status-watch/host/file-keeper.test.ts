import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { firstFeed } from '../src/advance';
import { fileKeeper } from './file-keeper';

const FEED = firstFeed('host', 1_800_000_000);

let folder = '';

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'kroma-status-'));
});

afterEach(async () => {
  await rm(folder, { recursive: true });
});

describe('a feed kept in a file', () => {
  it('has nothing before the first round', async () => {
    expect(await fileKeeper(join(folder, 'feed.json')).read()).toBeNull();
  });

  it('reads back what it wrote, and leaves no other file', async () => {
    const keeper = fileKeeper(join(folder, 'feed.json'));

    await keeper.write(FEED);

    expect(await keeper.read()).toEqual(FEED);
    expect(await readdir(folder)).toEqual(['feed.json']);
  });

  it('does not take a file it may not read for an absent one', async () => {
    await expect(fileKeeper(folder).read()).rejects.toThrow('EISDIR');
  });

  it('does not take a damaged file for an empty one', async () => {
    const path = join(folder, 'feed.json');
    await writeFile(path, '{"watcher":');

    await expect(fileKeeper(path).read()).rejects.toThrow();
  });
});
