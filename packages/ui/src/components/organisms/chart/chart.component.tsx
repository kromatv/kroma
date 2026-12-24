// <Chart>: a plot of one or more series over one shared scale.
//
// The Root owns the box, the scale and the paint, and it learns what to draw
// from its own direct children: a mark goes into the SVG, a scale reserves room
// beside the plot, the key sits under it. Only the SAMPLES are a `data` prop -
// they come off the wire, and a caller cannot be asked to write sixty of them
// in order.

import { isValidElement, type ReactNode } from 'react';
import { Box, Row } from '#ui/components/atoms/box';
import { directChildren } from '#ui/lib/parts/parts';
import { ChartContext } from './chart-context';
import { Area, Bar, Line } from './chart-marks.component';
import { ChartAxis, ChartFooter, ChartGrid, ChartLegend } from './chart-parts.component';
import { ChartPlot } from './chart-plot.component';
import type { ChartRootProps } from './chart-props';
import { useChartRoom } from './chart-room.hook';
import { useChartState } from './chart-state.hook';
import { ChartTooltip } from './chart-tooltip.component';

const LEGEND_GAP = 14;

const UNDER: ReadonlySet<unknown> = new Set([ChartLegend, ChartFooter]);

const isUnder = (node: ReactNode) => isValidElement(node) && UNDER.has(node.type);

function Root({ width, height, children, ...asked }: Readonly<ChartRootProps>) {
  const kids = directChildren(children);
  const { left, bottom, plot, onLayout } = useChartRoom({ width, height }, kids);
  const state = useChartState(asked, kids, plot);
  const caption = kids.filter(isUnder);
  return (
    <ChartContext value={state}>
      <Box onLayout={onLayout} dir="ltr">
        <Row align="flex-start">
          {left}
          <Box>
            <ChartPlot kids={kids} />
            {bottom}
          </Box>
        </Row>
        {caption.length > 0 ? (
          <Row wrap between gap={16} mt={LEGEND_GAP}>
            {caption}
          </Row>
        ) : null}
      </Box>
    </ChartContext>
  );
}

/**
 * A plot of one or more series over one shared scale.
 *
 * ```tsx
 * <Chart.Root data={samples} x="at" height={208} format={mbps} label="Debit">
 *   <Chart.Grid />
 *   <Chart.Area series="local" label="Local" />
 *   <Chart.Line series="remote" label="Distant" />
 *   <Chart.Axis edge="left" />
 *   <Chart.Axis edge="bottom" />
 *   <Chart.Tooltip />
 *   <Chart.Legend />
 * </Chart.Root>
 * ```
 */
const Chart = {
  Root,
  Grid: ChartGrid,
  Line,
  Area,
  Bar,
  Axis: ChartAxis,
  Tooltip: ChartTooltip,
  Legend: ChartLegend,
  Footer: ChartFooter,
};

export type { ChartRootProps } from './chart-props';
export { Chart };
