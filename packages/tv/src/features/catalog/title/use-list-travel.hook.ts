import { useHandTravel, useRevealRow } from '@kromatv/ui/kit';
import { useState } from 'react';

/** How tall a line is, the gap under it included. */
export const LINE_H = 96;

const ABOVE = 1;
const AHEAD = 6;

export interface ListPlace {
  /** The place the remote is at, kept second from the top. */
  at: number;
  /** How many lines show at once. */
  rows: number;
  /** Another value takes the list back to `at`, wherever a hand left it. */
  asked?: number;
}

/** Whether the list goes further than the window is tall from where it was. */
function useFar(offset: number, height: number): boolean {
  const [last, setLast] = useState({ offset, isFar: false });
  if (last.offset !== offset) {
    setLast({ offset, isFar: Math.abs(offset - last.offset) > height });
  }
  return last.isFar;
}

/** Where a list of `count` lines stands, and the lines to mount there. */
export function useListTravel(count: number, { at, rows, asked }: ListPlace) {
  const height = rows * LINE_H;
  const reach = Math.max(0, count * LINE_H - height);
  const shows = (offset: number) => at * LINE_H >= offset && (at + 1) * LINE_H <= offset + height;
  const hand = useHandTravel({ focused: at, shows, asked, onTake: useRevealRow() });

  const held = Math.max(0, (at - ABOVE) * LINE_H);
  const offset = Math.min(reach, hand.offset ?? held);
  const top = offset / LINE_H;
  const isMounted = (place: number) =>
    // The remote leaves the line it is at for one of those beside it, however far a hand went.
    Math.abs(place - at) <= 1 || (place >= top - AHEAD && place < top + rows + AHEAD);

  const scroll = { offset, reach, onTravel: hand.onTravel };
  return { scroll, isFar: useFar(offset, height), isMounted, onEnter: hand.onEnter };
}
