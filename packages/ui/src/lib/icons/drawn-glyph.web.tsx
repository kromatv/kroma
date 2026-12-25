import type { ReactElement } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import { classes } from '../style/classed';
import type { DrawnGlyphProps } from './drawn-glyph-types';
import { STROKE_PROP } from './stroke-prop';

const FIRM = StyleSheet.create({ firm: { flexShrink: 0 } }).firm;
const MIRROR = StyleSheet.create({ mirror: { transform: [{ scaleX: -1 }] } }).mirror;

const FADES = new Map<number | string, ViewStyle>();
function fade(opacity: number | string): ViewStyle {
  const hit = FADES.get(opacity);
  if (hit) {
    return hit;
  }
  const style = StyleSheet.create({ fade: { opacity, ...FIRM } as ViewStyle }).fade;
  FADES.set(opacity, style);
  return style;
}

/** Draws a glyph as a flex item that never shrinks; a translucent one fades on the <svg> itself. */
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
  const firm = opacity === 1 ? FIRM : fade(opacity);
  return (
    <Glyph
      size={size}
      color={color}
      className={classes(firm, mirror && MIRROR, style || null)}
      {...weight}
    />
  );
}
