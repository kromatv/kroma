import type { TextDirection } from '@kromatv/i18n';
import type { RefObject } from 'react';
import type { ScrollView } from 'react-native';
import { OVERSCAN } from '#ui/components/organisms/virtual/clip';
import { lineScrollX } from '#ui/lib/scroll/line-scroll';
import { maxOffset } from './edge-scroll';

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

/** Moves the rail to `offsetBy`, held inside the row, with the tiles there
 *  mounted first, and answers the offset it moved to. */
export function moveRail(rail: Readonly<RailMotion>, offsetBy: number): number {
  const viewport = rail.measured.current;
  const target = Math.round(
    Math.min(maxOffset(rail.count, rail.pitch, viewport), Math.max(0, offsetBy)),
  );
  rail.grow(Math.ceil((target + viewport) / rail.pitch) + OVERSCAN);
  if (rail.scoped) {
    rail.at.current = target;
    rail.setOffset(target);
    return target;
  }
  rail.scroller.current?.scrollTo({ x: lineScrollX(target, rail.dir), animated: true });
  return target;
}
