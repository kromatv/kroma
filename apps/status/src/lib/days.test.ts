import { describe, expect, it } from 'vitest';
import { daysOf, uptime } from '#status/lib/days';
import { NOON, serviceSeen } from '#status/test-support';

const HOUR = 3600;
const MIDNIGHT = NOON - 12 * HOUR;

describe('daysOf', () => {
  it('ends with the day the reader is in, ninety days in all', () => {
    const days = daysOf(serviceSeen(), NOON);

    expect(days).toHaveLength(90);
    expect(days.at(-1)).toMatchObject({ from: MIDNIGHT, watched: 12 * HOUR });
    expect(days.at(-1)?.to).toBe(new Date(2026, 11, 24).getTime() / 1000);
    expect(days[0]?.from).toBe(new Date(2026, 8, 25).getTime() / 1000);
  });

  it('gives each day its own part of an outage that went on past midnight', () => {
    const service = serviceSeen({ downs: [{ from: MIDNIGHT - HOUR, to: MIDNIGHT + 2 * HOUR }] });

    const downs = daysOf(service, NOON).map(({ down }) => down);

    expect(downs.slice(-3)).toEqual([0, HOUR, 2 * HOUR]);
  });

  it('has no time in a day from before the service was watched', () => {
    const [first] = daysOf(serviceSeen(), NOON);

    expect(first).toMatchObject({ watched: 0, down: 0 });
  });
});

describe('uptime', () => {
  it('is the share of the watched time that the service was there, since the first of it', () => {
    const service = serviceSeen({
      watched: [{ from: NOON - 1000, to: NOON }],
      downs: [{ from: NOON - 250, to: NOON }],
    });

    expect(uptime(service)).toEqual({ since: NOON - 1000, share: 0.75 });
    expect(uptime(serviceSeen())?.share).toBe(1);
  });

  it('is unknown for a service nobody watched', () => {
    expect(uptime(serviceSeen({ watched: [] }))).toBeNull();
  });
});
