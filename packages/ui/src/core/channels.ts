import { splitAlpha, withAlpha } from '#ui/core/tokens/colors';

export type Rgb = readonly [red: number, green: number, blue: number];

/** The red, green and blue of a colour written in hex or `rgb()`, whatever
 *  alpha it carries. Null for one that names no paint, a custom property or
 *  `transparent`. */
export function channelsOf(color: string): Rgb | null {
  const solid = withAlpha(splitAlpha(color).color, 1);
  const found = /^rgba?\((\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(solid);
  return found ? [Number(found[1]), Number(found[2]), Number(found[3])] : null;
}

/** Whether `paint` is a ground for dark ink. The bar sits above the middle: a
 *  grey wash a press lifts under light ink is still a dark ground. */
export function isLight([red, green, blue]: Rgb): boolean {
  return red * 0.299 + green * 0.587 + blue * 0.114 > 150;
}
