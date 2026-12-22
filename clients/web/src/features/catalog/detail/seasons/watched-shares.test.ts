import { ProgressEntry } from '@kromatv/client/media';
import { expect, it } from 'vitest';
import { watchedShares } from './watched-shares';

const stopped = (positionMs: number, durationMs: number | null, itemId = 'e1') =>
  ProgressEntry.parse({ itemId, positionMs, durationMs, updatedAt: '2026-01-01T00:00:00Z' });

const shares = (...entries: ProgressEntry[]) => Object.fromEntries(watchedShares(entries));

it('says how much of each title was watched, to the nearest hundredth', () => {
  expect(shares(stopped(1, 3), stopped(2, 3, 'e2'))).toEqual({ e1: 33, e2: 67 });
});

it('never says more than the whole of a title', () => {
  expect(shares(stopped(130, 120), stopped(1, 1, 'e2'))).toEqual({ e1: 100, e2: 100 });
});

it.each([
  ['never started', stopped(0, 120)],
  ['whose length nobody knows', stopped(30, null)],
  ['with no length', stopped(30, 0)],
])('leaves out a title %s', (_, entry) => {
  expect(shares(entry)).toEqual({});
});
