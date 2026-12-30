import { BaseSequencer, type TestSpecification } from 'vitest/node';
import type { Shard } from './shard';

/** What a file of each project takes, a file of any other being 1. A file that mocks a module
 *  loads everything it draws again. */
const COSTS = new Map([
  ['web-isolated', 4],
  ['native-isolated', 4],
  ['web-page-isolated', 8],
  ['native-page-isolated', 8],
]);

const byName = (one: string, other: string) => Number(one > other) - Number(one < other);

/** The run of `items` that one shard takes: every shard's costs about the same, and every item is
 *  in exactly one. */
export function shareOf<T>(
  items: readonly T[],
  cost: (item: T) => number,
  { index, total }: Shard,
): T[] {
  const whole = items.reduce((sum, item) => sum + cost(item), 0);
  let before = 0;
  return items.filter((item) => {
    const taker = Math.floor((before * total) / whole) + 1;
    before += cost(item);
    return taker === index;
  });
}

interface TestFile {
  project: { name: string };
  moduleId: string;
}

/** The files one shard runs, neighbours together: files of one project and one folder load the same
 *  modules, which every machine that meets them prepares again. */
export function filesOf<T extends TestFile>(files: readonly T[], shard: Shard): T[] {
  const neighbours = files.toSorted(
    (one, other) =>
      byName(one.project.name, other.project.name) || byName(one.moduleId, other.moduleId),
  );
  return shareOf(neighbours, ({ project }) => COSTS.get(project.name) ?? 1, shard);
}

/** Shares the test files between machines by what they cost, where vitest shares them by number. */
export class ShardByCost extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { shard } = this.ctx.config;
    return shard ? filesOf(files, { index: shard.index, total: shard.count }) : files;
  }
}
