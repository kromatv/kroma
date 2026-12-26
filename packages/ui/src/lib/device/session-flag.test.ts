// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { sessionFlag } from './session-flag';

it('holds from the moment it is set', () => {
  const flag = sessionFlag('kroma:seen');
  const before = flag.isSet();

  flag.set();

  expect([before, flag.isSet()]).toEqual([false, true]);
});

it('is never set where the browser refuses its storage', () => {
  vi.stubGlobal('sessionStorage', {
    getItem: () => {
      throw new Error('blocked');
    },
  });
  const flag = sessionFlag('kroma:seen');

  flag.set();

  expect(flag.isSet()).toBe(false);
});
