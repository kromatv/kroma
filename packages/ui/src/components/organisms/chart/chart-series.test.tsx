import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { SERIES_COLORS } from '#ui/core/tokens';
import { Area, Bar, Line } from './chart-marks.component';
import { isMark, seriesOf, topsOf } from './chart-series';

const SAMPLES = [
  { films: 1, tv: 2, music: 4 },
  { films: 3, tv: null, music: 1 },
];

const marks = (...nodes: readonly ReactNode[]) => nodes.filter(isMark);

describe('what a chart draws', () => {
  it('is its marks, and nothing else it was given', () => {
    const line = <Line series="films" />;

    expect(marks(line, 'films', null, <i>films</i>)).toEqual([line]);
  });

  it('is one series for each field, drawn as its first mark says', () => {
    const series = seriesOf(
      marks(
        <Area series="films" label="Films" />,
        <Line series="films" label="Again" />,
        <Line series="tv" />,
      ),
      SAMPLES,
    );

    expect(series.map(({ series: field, mark, label }) => [field, mark, label])).toEqual([
      ['films', 'area', 'Films'],
      ['tv', 'line', undefined],
    ]);
  });

  it('gives each series the next colour, and the last one to all past the palette', () => {
    const fields = ['a', 'b', 'c', 'd', 'e'];
    const lines = fields.map((field) => <Line key={field} series={field} />);

    const colors = seriesOf(marks(...lines), []).map(({ color }) => color);

    const last = SERIES_COLORS.at(-1);
    expect(colors).toEqual([...SERIES_COLORS, last, last]);
  });
});

describe('a stack of bars', () => {
  const stacked = seriesOf(
    marks(
      <Bar series="films" />,
      <Bar series="tv" stack />,
      <Bar series="music" stack />,
      <Bar series="other" />,
    ),
    SAMPLES,
  );

  it('stands each bar on the ones below it, a gap counting for nothing', () => {
    expect(stacked.map(({ base }) => base)).toEqual([undefined, [1, 3], [3, 3], undefined]);
  });

  it('is told apart from the next one', () => {
    expect(stacked.map(({ stackAt }) => stackAt)).toEqual([0, 0, 0, 1]);
  });

  it('is as high as its top, and has none where a sample is missing', () => {
    expect(topsOf(stacked).slice(0, 3)).toEqual([
      [1, 3],
      [3, null],
      [7, 4],
    ]);
  });

  it('takes the bars written after it, and not those of an earlier one', () => {
    const [, , , last] = seriesOf(
      marks(
        <Bar series="films" />,
        <Bar series="tv" stack />,
        <Bar series="music" />,
        <Bar series="other" stack />,
      ),
      SAMPLES,
    );

    expect([last?.base, last?.stackAt]).toEqual([[4, 1], 1]);
  });

  it('starts at the floor when its first bar asks to be stacked', () => {
    const [first] = seriesOf(marks(<Bar series="films" stack />), SAMPLES);

    expect([first?.base, first?.stackAt]).toEqual([undefined, 0]);
  });
});
