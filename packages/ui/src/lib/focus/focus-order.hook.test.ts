// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useFocusOrder } from './focus-order.hook';

function order(...lists: string[][]) {
  const [initialProps = []] = lists;
  const view = renderHook((keys: string[]) => useFocusOrder(keys), { initialProps });
  const first = view.result.current;
  for (const keys of lists.slice(1)) {
    view.rerender(keys);
  }
  return { first, last: view.result.current };
}

const inOrder = (places: ReadonlyMap<string, number>) =>
  [...places].sort(([, one], [, other]) => one - other).map(([key]) => key);

describe('the order the remote walks a list in', () => {
  it.each([
    ['at the top', ['trailer', 'seen', 'report']],
    ['in the middle', ['seen', 'trailer', 'report']],
    ['at the end', ['seen', 'report', 'trailer']],
  ])('gives a row that arrives late %s its place, and moves no other', (_where, keys) => {
    const { first, last } = order(['seen', 'report'], keys);

    expect(inOrder(last)).toEqual(keys);
    expect(last.get('seen')).toBe(first.get('seen'));
    expect(last.get('report')).toBe(first.get('report'));
  });

  it('follows a list written in another order', () => {
    const { last } = order(['a', 'b', 'c'], ['c', 'a', 'b']);

    expect(inOrder(last)).toEqual(['c', 'a', 'b']);
  });

  it('keeps every place above 0, where what stands before the list is', () => {
    const { last } = order(['c'], ['b', 'c'], ['a', 'b', 'c']);

    expect(Math.min(...last.values())).toBeGreaterThan(0);
  });

  it('settles on a list that says a key twice', () => {
    const { last } = order(['a', 'a']);

    expect([...last.keys()]).toEqual(['a']);
  });
});
