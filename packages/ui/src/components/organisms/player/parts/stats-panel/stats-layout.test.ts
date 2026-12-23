import { describe, expect, it } from 'vitest';
import { chartBand } from './stats-layout';

describe('chartBand', () => {
  it('shares the panel between charts set side by side, less the gaps', () => {
    expect(chartBand(1, 768)).toEqual({ stacked: false, gap: 26, chart: 724 });
    expect(chartBand(2, 768)).toEqual({ stacked: false, gap: 26, chart: 349 });
    expect(chartBand(3, 768)).toEqual({ stacked: false, gap: 26, chart: 224 });
  });

  it('stacks the charts at full width where the panel is too narrow for columns', () => {
    expect(chartBand(2, 559)).toEqual({ stacked: true, gap: 12, chart: 515 });
    expect(chartBand(2, 560)).toEqual({ stacked: false, gap: 26, chart: 245 });
  });

  it('gives a chart a whole number of pixels on a panel that has none', () => {
    expect(chartBand(2, 400.6).chart).toBe(356);
    expect(chartBand(2, 768.9).chart).toBe(349);
  });
});
