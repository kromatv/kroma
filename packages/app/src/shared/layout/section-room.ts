import type { TextDirection } from '@kromatv/i18n';
import type { ViewStyle } from 'react-native';

const WIDE = 680;

/** The padding at the two ends of a line. */
export interface LineGutters {
  paddingStart: number;
  paddingEnd: number;
}

/** How a row runs to the edge of the screen: the `margin` that takes it there, and the `gutters`
 *  that set its two ends back in line with the page. */
export interface RowEdges {
  margin?: ViewStyle;
  gutters: Partial<LineGutters>;
}

/** The room a section has: `width` between the page's margins, `wide` once words and pictures fit
 *  side by side. `gutters` keep words off the edges of the screen. A row or a band goes `across`
 *  the whole screen, or to its end when it starts `beside` something else. */
export interface Room {
  width: number;
  wide: boolean;
  gutters: LineGutters;
  across: { margin: ViewStyle; gutters: LineGutters };
  beside: Required<RowEdges>;
}

interface PageMargins {
  page: number;
  side: number;
  gutters: LineGutters;
}

/** The {@link Room} of a page `page` wide that pads itself by `side`, its rows by `gutters`. */
export function roomOf({ page, side, gutters }: Readonly<PageMargins>): Room {
  const paddingStart = side + gutters.paddingStart;
  const paddingEnd = side + gutters.paddingEnd;
  const width = page - paddingStart - paddingEnd;
  return {
    width,
    wide: width >= WIDE,
    gutters,
    across: { margin: { marginHorizontal: -side }, gutters: { paddingStart, paddingEnd } },
    beside: { margin: { marginEnd: -side }, gutters: { paddingEnd } },
  };
}

const points = (length: ViewStyle['paddingLeft']) => (typeof length === 'number' ? length : 0);

/** A shell's gutters, which it gives for the sides of the screen, for the ends of a line there. */
export function lineGutters(sides: Readonly<ViewStyle>, direction: TextDirection): LineGutters {
  const left = points(sides.paddingLeft);
  const right = points(sides.paddingRight);
  return direction === 'rtl'
    ? { paddingStart: right, paddingEnd: left }
    : { paddingStart: left, paddingEnd: right };
}
