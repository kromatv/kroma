import { expect, it, vi } from 'vitest';
import { tryUpTo, until } from './patience';

it('gives the first answer that is something', async () => {
  const answers = vi.fn(async () => 'here').mockResolvedValueOnce('here at once');

  await expect(until('a word', 1000, answers)).resolves.toBe('here at once');

  expect(answers).toHaveBeenCalledOnce();
});

it('asks again while nothing comes', async () => {
  const answers = vi.fn<() => Promise<string | undefined>>(async () => 'here');
  answers.mockResolvedValueOnce(undefined);

  await expect(until('a word', 1000, answers)).resolves.toBe('here');
});

it('says what it never saw, and for how long it looked', async () => {
  const nothing = vi.fn(async () => undefined);

  await expect(until('the menu', -1, nothing)).rejects.toThrow('never saw the menu');
});

it('tries no more than it was told, and says whether it worked', async () => {
  const isDone = vi.fn(async () => false);

  await expect(tryUpTo(3, isDone)).resolves.toBe(false);
  expect(isDone).toHaveBeenCalledTimes(3);

  isDone.mockResolvedValueOnce(true);
  await expect(tryUpTo(3, isDone)).resolves.toBe(true);
  expect(isDone).toHaveBeenCalledTimes(4);
});
