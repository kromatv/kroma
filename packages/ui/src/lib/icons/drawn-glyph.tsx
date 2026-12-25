import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import type { DrawnGlyphProps } from './drawn-glyph-types';
import { STROKE_PROP } from './stroke-prop';

const MIRROR = StyleSheet.create({ mirror: { transform: [{ scaleX: -1 }] } }).mirror;

/** Draws a glyph; a translucent one fades as a whole, on the drawing's own view. */
export function drawnGlyph({
  Glyph,
  size,
  color,
  opacity,
  thickness,
  mirror,
  style,
}: Readonly<DrawnGlyphProps>): ReactElement {
  const weight = { [STROKE_PROP]: thickness };
  return (
    <Glyph
      size={size}
      color={color}
      opacity={opacity}
      style={mirror || style ? [mirror && MIRROR, style] : undefined}
      {...weight}
    />
  );
}
