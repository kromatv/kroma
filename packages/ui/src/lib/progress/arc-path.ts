import type { RingGeometry } from './ring';

// A path that ends where it starts draws nothing.
const ALL_BUT_CLOSED = 0.9999;

/** The filled part of a ring as a path, from 3 o'clock, for a renderer that draws no dashes. Empty at
 *  nothing filled. */
export function arcPath(
  { centre, radius }: Pick<RingGeometry, 'centre' | 'radius'>,
  share: number,
): string {
  const drawn = Math.min(Math.max(share, 0), ALL_BUT_CLOSED);
  const angle = 2 * Math.PI * drawn;
  const x = centre + radius * Math.cos(angle);
  const y = centre + radius * Math.sin(angle);
  const large = drawn > 0.5 ? 1 : 0;
  return drawn === 0
    ? ''
    : `M${centre + radius} ${centre}A${radius} ${radius} 0 ${large} 1 ${x} ${y}`;
}
