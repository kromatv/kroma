import { describe, expect, it } from 'vitest';
import { chartGroups, withSamples } from './stats-series';

const meter = (key: string, value: number, chart?: string) => ({
  key,
  label: key,
  value,
  display: String(value),
  chart,
});

describe('withSamples', () => {
  it('adds the newest sample last and leaves the history it was given alone', () => {
    const before = new Map([['buffer', [12]]]);

    const after = withSamples(before, [meter('buffer', 11), meter('bitrate', 28)]);

    expect([...after]).toEqual([
      ['buffer', [12, 11]],
      ['bitrate', [28]],
    ]);
    expect(before.get('buffer')).toEqual([12]);
  });

  it('reads a value that is no number as zero', () => {
    const history = withSamples(new Map(), [meter('buffer', Number.NaN)]);

    expect(history.get('buffer')).toEqual([0]);
  });

  it('keeps the eighty samples a chart draws', () => {
    const full = new Map([['buffer', Array.from({ length: 80 }, (_, at) => at)]]);

    const samples = withSamples(full, [meter('buffer', 80)]).get('buffer');

    expect(samples).toHaveLength(80);
    expect(samples?.at(0)).toBe(1);
    expect(samples?.at(-1)).toBe(80);
  });

  it('forgets a meter the player stopped reporting', () => {
    const history = withSamples(new Map([['buffer', [12]]]), []);

    expect(history.has('buffer')).toBe(false);
  });
});

describe('chartGroups', () => {
  it('draws the meters of one chart together and every other one alone', () => {
    const [bandwidth, buffer, bitrate] = [
      meter('bandwidth', 46, 'throughput'),
      meter('buffer', 12),
      meter('bitrate', 28, 'throughput'),
    ];

    expect(chartGroups([bandwidth, buffer, bitrate])).toEqual([
      { id: 'throughput', meters: [bandwidth, bitrate], slot: 0 },
      { id: '@buffer', meters: [buffer], slot: 1 },
    ]);
  });

  it('starts each chart on the colour after the meters before it', () => {
    const slots = chartGroups([meter('a', 1, 'x'), meter('b', 1, 'x'), meter('c', 1)]).map(
      (group) => group.slot,
    );

    expect(slots).toEqual([0, 2]);
  });
});
