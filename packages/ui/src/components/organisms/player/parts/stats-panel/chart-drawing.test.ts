import { describe, expect, it } from 'vitest';
import { type ChartSeries, chartSeries, drawChart } from './chart-drawing';

// Ten pixels a sample, and one pixel a unit between 0 and 40.
const BOX = { width: 790, height: 40, padY: 0 };

const meter = (key: string, color?: 'accent') => ({
  key,
  label: key,
  value: 0,
  display: `${key} now`,
  color,
});
const series = (key: string, data: number[]): ChartSeries => ({
  key,
  display: key,
  color: '#3B7FD4',
  data,
});

describe('chartSeries', () => {
  it('gives each meter its samples and the next colour of the palette', () => {
    const history = new Map([['bitrate', [28, 29]]]);

    expect(chartSeries([meter('bandwidth'), meter('bitrate')], history, 0)).toEqual([
      { key: 'bandwidth', display: 'bandwidth now', color: '#3B7FD4', data: [] },
      { key: 'bitrate', display: 'bitrate now', color: '#C08420', data: [28, 29] },
    ]);
  });

  it('starts on its slot, repeats the last colour past the palette and lets a meter pick its own', () => {
    const colors = chartSeries(
      [meter('a'), meter('b'), meter('c'), meter('d', 'accent')],
      new Map(),
      1,
    ).map(({ color }) => color);

    expect(colors).toEqual(['#C08420', '#2E9E6E', '#2E9E6E', 'accent']);
  });
});

describe('drawChart', () => {
  it('draws a lone series as a line, a dot on its newest sample and a wash to the floor', () => {
    const drawn = drawChart([series('buffer', [0, 40])], BOX, {});

    expect(drawn).toEqual({
      traces: [{ key: 'buffer', color: '#3B7FD4', line: 'M780 40L790 0', dot: { x: 790, y: 0 } }],
      area: 'M780 40L790 0L790 40L780 40Z',
      band: '',
      referenceY: null,
    });
  });

  it('puts two series on one axis, with no wash under either', () => {
    const drawn = drawChart([series('up', [20, 40]), series('down', [0, 10])], BOX, {});

    expect(drawn.traces.map(({ line }) => line)).toEqual(['M780 20L790 0', 'M780 40L790 30']);
    expect(drawn.area).toBe('');
    expect(drawn.band).toBe('');
  });

  it('fills between two series when the chart asks for a band', () => {
    const pair = [series('up', [20, 40]), series('down', [0, 10])];

    expect(drawChart(pair, BOX, { band: true }).band).toBe('M780 20L790 0L790 30L780 40Z');
  });

  it('has no band to fill for one series', () => {
    expect(drawChart([series('up', [20, 40])], BOX, { band: true }).band).toBe('');
  });

  it('widens the axis to hold its reference line, down to a level of zero', () => {
    const above = drawChart([series('buffer', [0, 20])], BOX, { reference: 40 });
    const below = drawChart([series('buffer', [20, 40])], BOX, { reference: 0 });

    expect(above.referenceY).toBe(0);
    expect(above.traces[0]?.line).toBe('M780 40L790 20');
    expect(below.referenceY).toBe(40);
  });

  it('rounds its reference line to a tenth of a pixel', () => {
    expect(drawChart([series('buffer', [0, 30])], BOX, { reference: 10 }).referenceY).toBe(26.7);
  });

  it('draws neither line nor wash from a single sample', () => {
    const drawn = drawChart([series('buffer', [12])], BOX, {});

    expect(drawn.traces).toEqual([{ key: 'buffer', color: '#3B7FD4', line: '', dot: null }]);
    expect(drawn.area).toBe('');
  });
});
