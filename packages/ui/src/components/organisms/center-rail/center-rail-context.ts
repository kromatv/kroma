import type { Animated } from 'react-native';
import { trackPages } from '#ui/lib/motion/page-track';
import { partContext } from '#ui/lib/parts/part-context';

interface CenterRailState {
  at: Animated.Value;
  count: number;
  width: number;
  gap: number;
  /** The room the row has. */
  room: number;
  turnTo: (page: number) => void;
}

/** Where the row stands: `rested` follows `page` once the row has stopped there. */
interface CenterRailStand {
  page: number;
  rested: number;
}

export const [CenterRailContext, useCenterRail] = partContext<CenterRailState>('CenterRail.Root');

export const [StandContext, useStand] = partContext<CenterRailStand>('CenterRail.Root');

/** A value told from how far the item `index` is from the middle, `reach` items away and more being 1. */
export function trackAway(
  at: Animated.Value,
  { index, reach }: Readonly<{ index: number; reach: number }>,
  valueAt: (away: number) => number,
) {
  const stops = [-reach - 1, -reach, 0, reach, reach + 1].map((by) => index + by);
  return trackPages(at, stops, (page) => valueAt(Math.min(1, Math.abs(index - page) / reach)));
}
