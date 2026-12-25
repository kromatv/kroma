import { expect, it } from 'vitest';
import { nextTask } from './next-task';

it('lets what was asked for meanwhile go first', async () => {
  const done: string[] = [];
  setTimeout(() => done.push('a press'));

  await nextTask();

  expect(done).toEqual(['a press']);
});
