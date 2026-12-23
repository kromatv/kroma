import type { TextDirection } from '@kromatv/i18n';
import type { RefObject } from 'react';
import type { ScrollView } from 'react-native';
import { OVERSCAN } from '#ui/components/organisms/virtual/clip';
import { lineScrollX } from '#ui/lib/scroll/line-scroll';
import { edgeScrollOffset, maxOffset } from './edge-scroll';

/** What a rail moves with: the offset it translates under a D-pad, the
 *  scroller it pans under a pointer, and the window of tiles it mounts. */
export interface RailMotion {
  scoped: boolean;
  count: number;
  pitch: number;
  measured: RefObject<number>;
  at: RefObject<number>;
  scroller: RefObject<Pick<ScrollView, 'scrollTo'> | null>;
  dir: TextDirection;
  setOffset: (offset: number) => void;
  grow: (index: number) => void;
}

/** Records where the rail sits, for an event that comes before the next draw
 *  and for that draw. */
export function placeRail({ at, setOffset }: Pick<RailMotion, 'at' | 'setOffset'>, offset: number) {
  at.current = offset;
  setOffset(offset);
}

/** Moves the rail to `offsetBy`, held inside the row, with the tiles there
 *  mounted first, and answers the offset it moved to. */
export function moveRail(rail: Readonly<RailMotion>, offsetBy: number): number {
  const viewport = rail.measured.current;
  const target = Math.round(
    Math.min(maxOffset(rail.count, rail.pitch, viewport), Math.max(0, offsetBy)),
  );
  rail.grow(Math.ceil((target + viewport) / rail.pitch) + OVERSCAN);
  if (rail.scoped) {
    placeRail(rail, target);
    return target;
  }
  rail.scroller.current?.scrollTo({ x: lineScrollX(target, rail.dir), animated: true });
  return target;
}

/** Moves a translated rail as little as it takes to keep `margin` px of
 *  look-ahead past the tile at `index`. */
export function followTile(rail: Readonly<RailMotion>, index: number, margin: number) {
  const { at, count, measured, pitch } = rail;
  const row = { offset: at.current, viewport: measured.current, itemSize: pitch, count };
  placeRail(rail, edgeScrollOffset({ ...row, index, margin }));
}

/** Puts the rail back on its grid after its pitch changed, which nothing else
 *  will: `edgeScrollOffset` leaves an offset alone inside the margin. */
export function snapRail(rail: Readonly<Omit<RailMotion, 'scoped' | 'grow'>>) {
  const { at, count, pitch } = rail;
  const nearest = Math.max(0, Math.round(at.current / pitch) * pitch);
  const snapped = Math.round(Math.min(maxOffset(count, pitch, rail.measured.current), nearest));
  if (snapped === at.current) {
    return;
  }
  placeRail(rail, snapped);
  rail.scroller.current?.scrollTo({ x: lineScrollX(snapped, rail.dir), animated: false });
}
