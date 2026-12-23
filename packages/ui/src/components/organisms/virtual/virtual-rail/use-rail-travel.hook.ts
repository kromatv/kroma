import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { OVERSCAN } from '#ui/components/organisms/virtual/clip';
import { useKeyGrace } from '#ui/lib/keys/key-grace.hook';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { lineScrollX } from '#ui/lib/scroll/line-scroll';
import { maxOffset } from './edge-scroll';
import { followTile, moveRail, placeRail, type RailMotion } from './move-rail';
import { useRailIndex } from './rail-index.hook';

interface Travel {
  index?: number;
  onIndexChange?: (index: number) => void;
  onEndReached?: () => void;
  edgeMargin?: number;
}

type Report = (index: number) => void;

// Stable, so the tiles never rebuild when the row grows: one function, always
// seeing the current pitch and count. Not `useEffectEvent`, whose new closure
// per render moves every tile's `onFocus` and rebuilds the row.
function useSelect(motion: RailMotion, report: Report, travel: Travel) {
  const { scoped, count, pitch, grow } = motion;
  const { onEndReached, edgeMargin = 1 } = travel;
  const keyed = useKeyGrace(scoped);
  return useStableCallback((index: number) => {
    grow(index + OVERSCAN);
    if (index >= count - 1 - OVERSCAN) {
      onEndReached?.();
    }
    // A real scroller owns its position: the browser reveals a tab-focused
    // tile itself, and a tap must not yank the row out from under the finger.
    if (!scoped) {
      return;
    }
    report(index);
    // Only a PRESS moves the row: the navigator focuses whatever the cursor
    // enters, so scrolling on every focus change made the row creep sideways
    // under a wandering pointer.
    if (keyed()) {
      followTile(motion, index, edgeMargin * pitch);
    }
  });
}

/** What moves a row: the focus landing on a tile, a scroll, and a page. */
export function useRailTravel(motion: RailMotion, travel: Readonly<Travel>) {
  const { scoped, count, pitch, measured, at, dir, grow } = motion;
  const { index, onIndexChange, onEndReached } = travel;
  const bring = (tile: number) => moveRail(motion, tile * pitch);
  const report = useRailIndex({ index, onIndexChange, bring });
  const select = useSelect(motion, report, travel);

  const scroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = Math.round(lineScrollX(nativeEvent.contentOffset.x, dir));
    placeRail(motion, x);
    report(Math.round(x / pitch));
    grow(Math.ceil((x + measured.current) / pitch) + OVERSCAN);
    if (x >= maxOffset(count, pitch, measured.current) - OVERSCAN * pitch) {
      onEndReached?.();
    }
  };

  // A screenful less a tile, so the row overlaps itself by one. In PITCHES:
  // paging by the authored width left the row a fraction of a tile out of step.
  const page = (direction: 1 | -1) => {
    const step = Math.max(pitch, measured.current - pitch);
    const target = moveRail(motion, at.current + direction * step);
    if (scoped) {
      report(Math.round(target / pitch));
    }
  };

  return { select, scroll, page };
}
