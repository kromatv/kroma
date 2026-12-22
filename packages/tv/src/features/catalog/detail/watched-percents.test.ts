import { ItemId, type ProgressEntry } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { watchedPercents } from '#tv/features/catalog/detail/watched-percents';

const PILOT = ItemId.parse('e1');

const entry = (over: Partial<ProgressEntry> = {}): ProgressEntry => ({
  itemId: PILOT,
  positionMs: 300,
  durationMs: 1200,
  updatedAt: '',
  ...over,
});

const percentOf = (over: Partial<ProgressEntry>) => watchedPercents([entry(over)]).get(PILOT);

describe('how much of each title was watched', () => {
  it('is a whole percentage of its length', () => {
    expect(percentOf({ positionMs: 100, durationMs: 300 })).toBe(33);
  });

  it('stops at the whole title when the position is past its end', () => {
    expect(percentOf({ positionMs: 1300, durationMs: 1200 })).toBe(100);
  });

  it('counts a title one millisecond in as under way', () => {
    expect(percentOf({ positionMs: 1, durationMs: 1 })).toBe(100);
  });

  it.each([
    ['never started', { positionMs: 0 }],
    ['of no length', { durationMs: 0 }],
    ['of a length the server does not know', { durationMs: null }],
  ])('leaves out a title %s', (_what, over) => {
    expect(percentOf(over)).toBeUndefined();
  });
});
