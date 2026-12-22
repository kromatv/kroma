import { describe, expect, it } from 'vitest';
import { oneByOne } from './one-by-one';

describe('oneByOne', () => {
  it('starts an item only once the one before it has ended', async () => {
    const log: string[] = [];

    const results = await oneByOne([1, 2, 3], async (item) => {
      log.push(`start ${item}`);
      await Promise.resolve();
      log.push(`end ${item}`);
      return item * 2;
    });

    expect(log).toEqual(['start 1', 'end 1', 'start 2', 'end 2', 'start 3', 'end 3']);
    expect(results).toEqual([2, 4, 6]);
  });

  it('stops at the first item that throws', async () => {
    const seen: number[] = [];

    const run = oneByOne([1, 2, 3], (item) => {
      seen.push(item);
      return item === 2 ? Promise.reject(new Error('two')) : Promise.resolve(item);
    });

    await expect(run).rejects.toThrow('two');
    expect(seen).toEqual([1, 2]);
  });

  it('has nothing to run in an empty list', async () => {
    expect(await oneByOne([], () => Promise.resolve(1))).toEqual([]);
  });
});
