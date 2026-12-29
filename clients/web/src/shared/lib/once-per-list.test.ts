import { expect, it, vi } from 'vitest';
import { oncePerList } from './once-per-list';

it('works an answer out once for a list, and again for another that reads the same', () => {
  const work = vi.fn((list: readonly number[]) => ({ sum: list.reduce((a, b) => a + b, 0) }));
  const total = oncePerList(work);
  const list = [1, 2, 3];

  const answers = [total(list), total(list), total([1, 2, 3])];

  expect(answers).toEqual([{ sum: 6 }, { sum: 6 }, { sum: 6 }]);
  expect(answers[1]).toBe(answers[0]);
  expect(work).toHaveBeenCalledTimes(2);
});
