import { WHEEL_COLORS } from '@kromatv/ui/tokens';

/** One way through the picture of the router, in thousandths of its side. */
export interface DoorWire {
  id: string;
  color: string;
  path: string;
}

/** The calls from outside, which end at the router. */
export const STOPPED: readonly DoorWire[] = [
  { id: 'television', color: '#fff', path: 'M300 418C300 540 390 560 390 684' },
  { id: 'phone', color: '#fff', path: 'M842 412C842 560 640 560 640 684' },
];

/** The way of a film: out of the house, to the relay, then to each screen. */
export const CARRIED: readonly DoorWire[] = [
  { id: 'server', color: WHEEL_COLORS[1], path: 'M500 762L500 588' },
  { id: 'television', color: WHEEL_COLORS[4], path: 'M446 524C350 516 300 480 300 418' },
  { id: 'phone', color: WHEEL_COLORS[2], path: 'M554 524C700 520 842 500 842 412' },
];
