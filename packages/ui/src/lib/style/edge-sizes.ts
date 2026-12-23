import type { ViewStyle } from 'react-native';

interface EdgeSizes {
  top: number;
  bottom: number;
  start: number;
  end: number;
}

/** A style value in px, where one that is not a number counts as none. */
const pxOf = (value: unknown): number => (typeof value === 'number' ? value : 0);

/** The padding or the margin a style states on each edge, in px: its own, then the one
 * of its axis, then the one all round. */
function edgesOf(style: ViewStyle, side: 'padding' | 'margin'): EdgeSizes {
  const block = style[`${side}Vertical` as const] ?? style[side];
  const inline = style[`${side}Horizontal` as const] ?? style[side];
  return {
    top: pxOf(style[`${side}Top` as const] ?? block),
    bottom: pxOf(style[`${side}Bottom` as const] ?? block),
    start: pxOf(style[`${side}Start` as const] ?? inline),
    end: pxOf(style[`${side}End` as const] ?? inline),
  };
}

export { edgesOf, pxOf };
