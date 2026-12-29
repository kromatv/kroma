import {
  Box,
  ease,
  FocusColumn,
  FocusPlace,
  GlideView,
  RING_ROOM,
  styles,
  useReducedMotion,
} from '@kromatv/ui/kit';
import { type ReactElement, useState } from 'react';

/** How tall a line is, the gap under it included. */
export const LINE_H = 96;
/** The gap under a line. */
export const LINE_GAP = 8;

const ABOVE = 1;
const AHEAD = 6;
const SLIDE_MS = 240;

const s = styles({
  window: { overflow: 'hidden', p: RING_ROOM, m: -RING_ROOM },
  line: { absolute: true, start: 0, end: 0, h: LINE_H - LINE_GAP },
});

interface Slide {
  count: number;
  /** The place the remote is at, kept second from the top. */
  at: number;
  /** How many lines show at once. */
  rows: number;
}

interface SlidingListProps<T> extends Omit<Slide, 'count'> {
  data: readonly T[];
  renderLine: (item: T, at: number) => ReactElement;
}

/** The line on top, and whether it is further from the one before than the window is tall. */
function useTop({ count, at, rows }: Slide) {
  const top = Math.max(0, Math.min(at - ABOVE, count - rows));
  const [last, setLast] = useState({ top, isFar: false });
  if (last.top !== top) {
    setLast({ top, isFar: Math.abs(top - last.top) > rows });
  }
  return last;
}

/** Lines one under the other, sliding under the remote a line at a time. Only those around the ones
 *  on screen are mounted, so a list of hundreds costs what a short one does. */
export function SlidingList<T>({ data, at, rows, renderLine }: Readonly<SlidingListProps<T>>) {
  const isStill = useReducedMotion();
  const count = data.length;
  const { top, isFar } = useTop({ count, at, rows });
  const from = Math.max(0, top - AHEAD);

  return (
    <Box style={[s.window, { height: Math.min(count, rows) * LINE_H + RING_ROOM * 2 }]}>
      <GlideView y={-top * LINE_H} ms={SLIDE_MS} easing={ease.out} still={isStill || isFar}>
        <FocusColumn style={{ height: count * LINE_H }}>
          {data.slice(from, top + rows + AHEAD).map((item, step) => {
            const place = from + step;
            return (
              <Box key={place} style={[s.line, { top: place * LINE_H }]}>
                <FocusPlace at={place}>{renderLine(item, place)}</FocusPlace>
              </Box>
            );
          })}
        </FocusColumn>
      </GlideView>
    </Box>
  );
}
