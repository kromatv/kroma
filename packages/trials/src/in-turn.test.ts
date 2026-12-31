import { expect, it } from 'vitest';
import { inTurn } from './in-turn';

it('starts a step once the one before it has ended', async () => {
  const log: string[] = [];
  const step = async (name: string, at: number) => {
    log.push(`${at} ${name} starts`);
    await Promise.resolve();
    log.push(`${at} ${name} ends`);
  };

  await inTurn(['one', 'two'], step);

  expect(log).toEqual(['0 one starts', '0 one ends', '1 two starts', '1 two ends']);
});

it('stops at the first step that fails', async () => {
  const begun: number[] = [];
  const step = async (number: number) => {
    begun.push(number);
    if (number === 2) {
      throw new Error('no two');
    }
  };

  await expect(inTurn([1, 2, 3], step)).rejects.toThrow('no two');

  expect(begun).toEqual([1, 2]);
});
