import { type ReactElement, type ReactNode, useMemo, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { partsOf } from '#ui/lib/parts/parts';
import { AXIS_ROOM, ChartAxis, type ChartAxisProps } from './chart-parts.component';
import type { ChartRootProps } from './chart-props';

const HEIGHT = 180;

const roomOf = (axis: ReactElement<ChartAxisProps> | undefined) =>
  axis ? (axis.props.room ?? AXIS_ROOM[axis.props.edge]) : 0;

/** The scales a chart was given, and the box they leave to the drawing. A chart
 *  with no width of its own measures the one it is given. */
export function useChartRoom(
  { width, height = HEIGHT }: Pick<ChartRootProps, 'width' | 'height'>,
  kids: ReactNode[],
) {
  const [measured, setMeasured] = useState(0);
  const axes = partsOf(kids, ChartAxis);
  const left = axes.find((axis) => axis.props.edge === 'left');
  const bottom = axes.find((axis) => axis.props.edge === 'bottom');
  const across = Math.max(0, (width ?? measured) - roomOf(left));
  const down = Math.max(0, height - roomOf(bottom));
  const plot = useMemo(() => ({ width: across, height: down }), [across, down]);
  const measure = (event: LayoutChangeEvent) =>
    setMeasured(Math.round(event.nativeEvent.layout.width));
  return { left, bottom, plot, onLayout: width === undefined ? measure : undefined };
}
