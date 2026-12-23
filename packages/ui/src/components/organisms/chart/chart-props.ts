import type { ReactNode } from 'react';
import type { ChangeDetails } from '#ui/lib/control';
import type { ChartPoint } from './chart-scale';

export interface ChartRootProps {
  /** The samples, oldest first. */
  data: readonly ChartPoint[];
  /** The field naming each sample along the bottom edge. Omit it and the
   *  samples go unnamed, which is what a sparkline wants. */
  x?: string;
  /** The whole chart's width. Omit it and the Root measures its own box, which
   *  costs one frame before the first paint. */
  width?: number;
  /** The plot's height, plus whatever a bottom scale reserves. Defaults to 180. */
  height?: number;
  /** Pins the low end of the scale, which is otherwise read off the data. */
  min?: number;
  /** Pins the high end. A `max` at or below `min` is widened rather than
   *  refused. */
  max?: number;
  /** How a value is written on a scale and in the readout. */
  format?: (value: number) => string;
  /** Names the PLOT to assistive tech, which cannot read a drawing: say what it
   *  shows and how it is going. A plot with no name is decoration, and is
   *  hidden from the accessibility tree rather than announced as an image. */
  label?: string;
  /** The sample the readout is on, as an index into `data`. */
  active?: number | null;
  defaultActive?: number | null;
  /** `details.cancel()` keeps the readout where it was. */
  onActiveChange?: (index: number | null, details: ChangeDetails) => void;
  /** The grid, the marks, the scales, the key and the readout. Only a DIRECT
   *  child takes part: the Root sorts them to know what belongs where. */
  children?: ReactNode;
}
