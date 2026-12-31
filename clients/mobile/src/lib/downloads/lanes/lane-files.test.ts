import { mediaItem } from '@kromatv/client/test';
import { beforeEach, describe, expect, it } from 'vitest';
import { disk, filmOf, laneOf } from './phone-disk.fixture';

const { filesInLanes, joinLanes, keepPlan, laneFiles, plansLeft } = await import('./lane-files');
const { DIR } = await import('../paths');

const cut = { lanes: 3, stripe: 100 };
const meta = {
  item: mediaItem('i1', { title: 'Heat' }),
  fileUri: `${DIR}i1.mp4`,
  raw: false,
  estimatedTotal: null,
  cut,
};

function arrives(film: Uint8Array): void {
  for (const [lane, uri] of laneFiles(meta).entries()) {
    disk.files.set(uri, laneOf(film, cut, lane));
  }
}

beforeEach(() => disk.files.clear());

describe('joinLanes', () => {
  it.each([
    ['whose last block is short', 1234],
    ['that ends with a turn', 900],
    ['shorter than a turn', 42],
  ])('puts a film %s together and leaves nothing else', async (_, length) => {
    const film = filmOf(length);
    arrives(film);
    await keepPlan(meta);

    await joinLanes(meta);

    expect([...disk.files.keys()]).toEqual([meta.fileUri]);
    expect(disk.files.get(meta.fileUri)).toEqual(film);
  });

  it('refuses lanes that are not of one file, and keeps them for whoever cleans up', async () => {
    arrives(filmOf(1234));
    disk.files.set(laneFiles(meta)[1] ?? '', filmOf(7));

    await expect(joinLanes(meta)).rejects.toThrow('not of one file');

    expect(filesInLanes(meta).filter((uri) => disk.files.has(uri))).toHaveLength(4);
  });

  it('refuses to join when a lane is not there', async () => {
    arrives(filmOf(1234));
    disk.files.delete(laneFiles(meta)[2] ?? '');

    await expect(joinLanes(meta)).rejects.toThrow('no file');
  });
});

describe('plansLeft', () => {
  it('finds the downloads in lanes, and passes over what is not one', async () => {
    await keepPlan(meta);
    disk.files.set(`${DIR}i2.mp4.plan`, new TextEncoder().encode('{"cut'));
    const inOne = JSON.stringify({ ...meta, cut: undefined });
    disk.files.set(`${DIR}i3.mp4.plan`, new TextEncoder().encode(inOne));
    disk.files.set(`${DIR}i4.mp4`, filmOf(10));

    await expect(plansLeft()).resolves.toEqual([meta]);
  });

  it('passes over a download that ends while they are read', async () => {
    await keepPlan(meta);

    const left = plansLeft();
    disk.files.clear();

    await expect(left).resolves.toEqual([]);
  });
});
