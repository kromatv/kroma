import type { ReactNode } from 'react';
import type { PointerEvent } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Svg } from '#ui/lib/host/svg.component';
import { partsOf } from '#ui/lib/parts/parts';
import { type ChartState, useChart } from './chart-context';
import { ChartGrid } from './chart-parts.component';
import { ChartTooltip } from './chart-tooltip.component';
import { indexAtX } from './chart-scale';
import { isMark } from './chart-series';

function trackOf({ count, plot, band, active, setActive }: ChartState) {
  return {
    onPointerMove: ({ nativeEvent }: PointerEvent) => {
      const next = indexAtX(nativeEvent.offsetX, count, plot.width, band);
      if (next !== active) {
        setActive(next);
      }
    },
    onPointerLeave: () => setActive(null),
  };
}

const nameOf = (label: string | undefined) =>
  label
    ? ({ accessibilityRole: 'image', accessibilityLabel: label } as const)
    : { accessible: false, 'aria-hidden': true };

/** The drawing: the grid under the marks, and the readout over them. */
export function ChartPlot({ kids }: Readonly<{ kids: ReactNode[] }>) {
  const state = useChart('Root');
  const { width, height } = state.plot;
  const readout = partsOf(kids, ChartTooltip);
  return (
    <Box
      w={width}
      h={height}
      {...nameOf(state.label)}
      {...(readout.length > 0 ? trackOf(state) : null)}
    >
      {partsOf(kids, ChartGrid)}
      {width > 0 && height > 0 ? (
        <Svg width={width} height={height} pointerEvents="none">
          {kids.filter(isMark)}
        </Svg>
      ) : null}
      {readout}
    </Box>
  );
}
