import type { FieldBox } from '#site/lib/field-dom';

const BLEED = 4;

const WEIGHTS = ['100', '200', '300', '400', '500', '600', '700', '800', '900'] as const;

const weightOf = (weight: string) => WEIGHTS.find((known) => known === weight) ?? '400';

/**
 * How to draw a layer over a field measured as `box`: the `layer` itself,
 * which runs past the field's sides so a chip at the edge of a line is drawn
 * whole, the field's `type`, and the `text` set in it, scrolled as the field is.
 */
export function mirrorGeometry(box: FieldBox) {
  const type = {
    fontFamily: box.fontFamily,
    fontSize: box.fontSize,
    fontWeight: weightOf(box.fontWeight),
    lineHeight: box.lineHeight,
    letterSpacing: box.letterSpacing,
  };
  return {
    layer: {
      top: box.top,
      left: box.left - BLEED,
      width: box.width + 2 * BLEED,
      height: box.height,
    },
    type,
    text: {
      ...type,
      paddingTop: box.padding.top,
      paddingRight: box.padding.right + BLEED,
      paddingBottom: box.padding.bottom,
      paddingLeft: box.padding.left + BLEED,
      transform: [{ translateY: -box.scrollTop }],
    },
  };
}
