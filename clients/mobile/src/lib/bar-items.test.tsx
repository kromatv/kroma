// @vitest-environment jsdom

import type { PageBarEntry, PageBarItem } from '@kromatv/ui/kit';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBarItems } from './bar-items.hook';

const invite = (onPress: () => void): PageBarItem => ({
  icon: 'plus',
  label: 'Invite',
  onPress,
});

const more = (onPress: () => void): PageBarItem => ({
  icon: 'dots',
  label: 'More actions',
  menu: [{ label: 'Upload', onPress }],
});

const tap = (entry?: PageBarEntry) => entry?.onPress?.();

function bar() {
  const { result } = renderHook(useBarItems);
  const hold = (id: string, item: PageBarItem | null) => act(() => result.current.hold(id, item));
  return { result, hold };
}

afterEach(cleanup);

describe('the controls a bar holds for its page', () => {
  it('stand in the order the page gave them, and go when it takes them back', () => {
    const { result, hold } = bar();

    hold('a', more(vi.fn()));
    hold('b', invite(vi.fn()));
    hold('a', more(vi.fn()));
    expect(result.current.items.map((item) => item.label)).toEqual(['More actions', 'Invite']);

    hold('a', null);
    expect(result.current.items.map((item) => item.label)).toEqual(['Invite']);
  });

  it('run what the page last gave, without the bar being drawn again', () => {
    const { result, hold } = bar();
    const [first, last, upload] = [vi.fn(), vi.fn(), vi.fn()];
    hold('a', invite(first));
    hold('b', more(first));
    const { items } = result.current;

    hold('a', invite(last));
    hold('b', more(upload));
    tap(items[0]);
    tap(items[1]?.menu?.[0]);

    expect(result.current.items).toBe(items);
    expect([first, last, upload].map((press) => press.mock.calls.length)).toEqual([0, 1, 1]);
  });

  it('do nothing where they only open a menu', () => {
    const { result, hold } = bar();
    const upload = vi.fn();
    hold('a', more(upload));

    tap(result.current.items[0]);

    expect(upload).not.toHaveBeenCalled();
  });

  it('do nothing once the page has taken them back', () => {
    const { result, hold } = bar();
    const press = vi.fn();
    hold('a', invite(press));
    hold('b', more(press));
    const [add, menu] = result.current.items;

    hold('a', null);
    hold('b', invite(press));
    tap(add);
    tap(menu?.menu?.[0]);
    hold('b', null);
    tap(menu?.menu?.[0]);

    expect(press).not.toHaveBeenCalled();
  });
});
