import { describe, expect, it } from 'vitest';
import { filesOf, ShardByCost, shareOf } from './shard-by-cost';

const each = <T>(total: number, take: (index: number) => T) =>
  Array.from({ length: total }, (_, at) => take(at + 1));

describe('the share of one machine', () => {
  it('gives neighbours to one machine and every item to exactly one', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];

    const shares = each(3, (index) => shareOf(items, () => 1, { index, total: 3 }));

    expect(shares).toEqual([
      ['a', 'b'],
      ['c', 'd'],
      ['e', 'f'],
    ]);
  });

  it('gives fewer items to the machine that has the costly ones', () => {
    const costs = [1, 1, 1, 1, 4];

    const shares = each(2, (index) => shareOf(costs, (cost) => cost, { index, total: 2 }));

    expect(shares).toEqual([[1, 1, 1, 1], [4]]);
  });

  it('leaves machines without work when there are more of them than items', () => {
    const shares = each(3, (index) => shareOf(['a'], () => 1, { index, total: 3 }));

    expect(shares).toEqual([['a'], [], []]);
  });
});

const file = (project: string, moduleId: string) => ({ project: { name: project }, moduleId });

const plain = each(8, (index) => `/core/${index}.test.ts`);

const files = [
  file('web-page-isolated', '/kit/dialog.test.tsx'),
  ...[3, 7, 0, 5, 2, 6, 1, 4]
    .flatMap((at) => plain.slice(at, at + 1))
    .map((path) => file('web', path)),
];

interface Sequencer {
  shard: (all: typeof files) => Promise<typeof files>;
}

const sequencerOf = (config: { shard?: { index: number; count: number } }): Sequencer =>
  Reflect.construct(ShardByCost, [{ config }]);

const paths = (taken: readonly { moduleId: string }[]) => taken.map(({ moduleId }) => moduleId);

describe('the test files of one shard', () => {
  it('counts a drawn file that mocks a module for eight of the plain ones', () => {
    const shares = each(2, (index) => paths(filesOf(files, { index, total: 2 })));

    expect(shares).toEqual([plain, ['/kit/dialog.test.tsx']]);
  });

  it('is what vitest runs on that machine', async () => {
    const sequencer = sequencerOf({ shard: { index: 2, count: 2 } });

    expect(paths(await sequencer.shard(files))).toEqual(['/kit/dialog.test.tsx']);
  });

  it('is every file when the run is not shared', async () => {
    const sequencer = sequencerOf({});

    expect(await sequencer.shard(files)).toEqual(files);
  });
});
