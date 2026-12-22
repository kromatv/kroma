import { describe, expect, it } from 'vitest';
import { daysLeft } from './days-left';

const NOW = 1_800_000_000_000;
const HOUR = 3600;

describe('daysLeft', () => {
  it.each([
    { hours: 72, left: 3 },
    { hours: 49, left: 3 },
    { hours: 1, left: 1 },
    { hours: 0, left: 0 },
    { hours: -30, left: 0 },
  ])('counts $left for a date $hours hours away', ({ hours, left }) => {
    expect(daysLeft(NOW / 1000 + hours * HOUR, NOW)).toBe(left);
  });
});
