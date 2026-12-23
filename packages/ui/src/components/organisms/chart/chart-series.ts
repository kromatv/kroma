import { isValidElement, type ReactElement, type ReactNode } from 'react';
import type { ColorValue } from '#ui/core';
import { SERIES_COLORS } from '#ui/core/tokens';
import type { ChartMark, ChartSeries } from './chart-context';
import { Area, Bar, type ChartBarProps, type ChartTraceProps, Line } from './chart-marks.component';
import { type ChartPoint, columnOf, stackBase } from './chart-scale';

type Column = readonly (number | null)[];
type MarkElement = ReactElement<ChartTraceProps & ChartBarProps>;

const MARKS = new Map<unknown, ChartMark>([
  [Line, 'line'],
  [Area, 'area'],
  [Bar, 'bar'],
]);

export function isMark(node: ReactNode): node is MarkElement {
  return isValidElement(node) && MARKS.has(node.type);
}

const markOf = ({ type }: MarkElement): ChartMark => MARKS.get(type) ?? 'line';

// By POSITION and never cycled, so a reader who learned that blue is the remote
// traffic does not find it repainted when a series drops out. Past the palette
// the last slot repeats rather than inventing a hue that fails the CVD checks.
function slotColor(at: number): ColorValue {
  return SERIES_COLORS.reduce<ColorValue>(
    (color, next, slot) => (slot <= at ? next : color),
    SERIES_COLORS[0],
  );
}

function stacker(count: number) {
  const stacks: Column[][] = [];
  return ({ type, props }: MarkElement, column: Column) => {
    if (type !== Bar) {
      return {};
    }
    const under = props.stack ? stacks.at(-1) : undefined;
    const base = under && stackBase(under, count);
    if (under) {
      under.push(column);
    } else {
      stacks.push([column]);
    }
    return { base, stackAt: stacks.length - 1 };
  };
}

/** What the marks draw, one entry a series: the first mark of a series is the
 *  one that says how it is drawn. */
export function seriesOf(
  marks: readonly MarkElement[],
  data: readonly ChartPoint[],
): ChartSeries[] {
  const stand = stacker(data.length);
  const seen = new Set<string>();
  const drawn = marks.filter(({ props }) => !seen.has(props.series) && seen.add(props.series));
  return drawn.map((element, at) => {
    const { series, label, color = slotColor(at) } = element.props;
    const column = columnOf(data, series);
    const { base, stackAt } = stand(element, column);
    return { series, label, color, mark: markOf(element), column, base, stackAt };
  });
}

/** The top of each series, sample by sample: a stacked bar is read at the top of
 *  its stack, so that is what the scale has to reach. */
export function topsOf(series: readonly ChartSeries[]): Column[] {
  return series.map(({ column, base }) =>
    column.map((value, at) => (value === null ? null : value + (base?.[at] ?? 0))),
  );
}
