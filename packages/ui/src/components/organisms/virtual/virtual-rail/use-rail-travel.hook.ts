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

// Not `useEffectEvent`: a new closure per render would rebuild every tile of the row.
function useSelect(motion: RailMotion, report: Report, travel: Travel) {
  const { scoped, count, pitch, grow } = motion;
  const { onEndReached, edgeMargin = 1 } = travel;
  const keyed = useKeyGrace(scoped);
  return useStableCallback((index: number) => {
    grow(index + OVERSCAN);
    if (index >= count - 1 - OVERSCAN) {
      onEndReached?.();
    }
    // The platform owns a real scroller's position: the browser shows a focused tile itself, and a
    // tap must not move the row.
    if (!scoped) {
      return;
    }
    report(index);
    // Only a press moves the row: the navigator focuses whatever the cursor enters.
    if (keyed()) {
      followTile(motion, index, edgeMargin * pitch);
    }
  });
}

/** Draws what the row brings in at `x`, and asks for more at its end. */
function useArrival(motion: RailMotion, { onEndReached }: Travel): (x: number) => void {
  const { count, pitch, measured, grow } = motion;
  return (x) => {
    grow(Math.ceil((x + measured.current) / pitch) + OVERSCAN);
    if (x >= maxOffset(count, pitch, measured.current) - OVERSCAN * pitch) {
      onEndReached?.();
    }
  };
}

/** What moves a row: the focus landing on a tile, a scroll, and a page. */
export function useRailTravel(motion: RailMotion, travel: Readonly<Travel>) {
  const { scoped, pitch, measured, at, dir } = motion;
  const { index, onIndexChange } = travel;
  const bring = (tile: number) => moveRail(motion, tile * pitch);
  const report = useRailIndex({ index, onIndexChange, bring });
  const select = useSelect(motion, report, travel);
  const arrive = useArrival(motion, travel);

  // A hand on a row the focus moves: the focus stays on its tile.
  const turn = (x: number) => {
    placeRail(motion, x);
    arrive(x);
  };

  const scroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = Math.round(lineScrollX(nativeEvent.contentOffset.x, dir));
    placeRail(motion, x);
    report(Math.round(x / pitch));
    arrive(x);
  };

  // In pitches: the authored width left the row a fraction of a tile out of step.
  const page = (direction: 1 | -1) => {
    const step = Math.max(pitch, measured.current - pitch);
    const target = moveRail(motion, at.current + direction * step);
    if (scoped) {
      report(Math.round(target / pitch));
    }
  };

  return { select, scroll, turn, page };
}
