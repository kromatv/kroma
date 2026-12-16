import { describe, expect, it } from 'vitest';
import { bandwidthPoints, bandwidthScale } from './bandwidth-points';
import type { VpnBandwidthView } from './schemas';

const TOTALS = {
  sealedDownBytes: 0,
  sealedUpBytes: 0,
  unsealedDownBytes: 0,
  unsealedUpBytes: 0,
  bypassDownBytes: 0,
  bypassUpBytes: 0,
  sealedSecs: 0,
  unsealedSecs: 0,
};

function view(series: Partial<VpnBandwidthView['series']>): VpnBandwidthView {
  return {
    range: '24h',
    startedAt: 1_000,
    stepSecs: 600,
    series: {
      sealedDown: [],
      sealedUp: [],
      unsealedDown: [],
      unsealedUp: [],
      bypassDown: [],
      bypassUp: [],
      unsealedSecs: [],
      ...series,
    },
    totals: TOTALS,
    bridgeConfigured: true,
  };
}

const secondsAt = (at: number) => String(at);

describe('bandwidthPoints', () => {
  it('names each bucket by the second it opens on', () => {
    const points = bandwidthPoints(view({ sealedDown: [1, 2, 3] }), 'down', secondsAt);

    expect(points.map((point) => point.at)).toEqual(['1000', '1600', '2200']);
  });

  it('reads the columns of the direction it was asked for', () => {
    const both = view({ sealedDown: [10], sealedUp: [4], unsealedUp: [6], bypassUp: [1] });

    const points = bandwidthPoints(both, 'up', secondsAt);

    expect(points).toEqual([{ at: '1000', sealed: 4, unsealed: 6, bypass: 1 }]);
  });

  it('reads a column the server sent short as zero so the bands stay aligned', () => {
    const ragged = view({ sealedDown: [10, 20], unsealedDown: [5] });

    const points = bandwidthPoints(ragged, 'down', secondsAt);

    expect(points).toEqual([
      { at: '1000', sealed: 10, unsealed: 5, bypass: 0 },
      { at: '1600', sealed: 20, unsealed: 0, bypass: 0 },
    ]);
  });

  it('draws nothing over a window with no buckets', () => {
    const points = bandwidthPoints(view({}), 'down', secondsAt);

    expect(points).toEqual([]);
  });
});

function stack(sealed: number, unsealed = 0, bypass = 0) {
  return { at: '', sealed, unsealed, bypass };
}

const KIB = 1024;
const MIB = 1024 * KIB;

describe('bandwidthScale', () => {
  it('draws the zero line alone when nothing moved', () => {
    expect(bandwidthScale([stack(0), stack(0)])).toEqual({ max: undefined, ticks: 1 });
  });

  it('spreads a few stray bytes over a kibibyte a level rather than over one byte', () => {
    expect(bandwidthScale([stack(1), stack(0)])).toEqual({ max: 4 * KIB, ticks: 5 });
  });

  it('reaches the top of the highest stack, not of one band', () => {
    const scale = bandwidthScale([stack(2 * MIB, 1 * MIB, 1 * MIB)]);

    expect(scale.max).toBe(4 * MIB);
  });

  it('steps in powers of two, so every level is a round size', () => {
    const scale = bandwidthScale([stack(1.5 * MIB)]);

    expect(scale.max).toBe(2 * MIB);
    expect(levels(scale)).toEqual([0, 512 * KIB, MIB, 1.5 * MIB, 2 * MIB]);
  });

  it('never repeats a label once the levels are written as sizes', () => {
    const scale = bandwidthScale([stack(3), stack(700), stack(90)]);

    const labels = levels(scale).map((level) => `${Math.round(level / KIB)} KB`);

    expect(new Set(labels).size).toBe(labels.length);
  });
});

function levels({ max = 1, ticks }: { max: number | undefined; ticks: number }): number[] {
  return Array.from({ length: ticks }, (_, at) => (max * at) / (ticks - 1));
}
