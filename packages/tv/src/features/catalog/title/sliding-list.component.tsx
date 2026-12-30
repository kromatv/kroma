import {
  Box,
  ease,
  FocusColumn,
  FocusPlace,
  GlideView,
  RING_ROOM,
  type Strip,
  StripScroller,
  styles,
  useReducedMotion,
} from '@kromatv/ui/kit';
import { type ReactElement, useRef } from 'react';
import type { View } from 'react-native';
import { LINE_H, type ListPlace, useListTravel } from './use-list-travel.hook';

/** The gap under a line. */
export const LINE_GAP = 8;

const SLIDE_MS = 240;

const s = styles({
  window: { overflow: 'hidden', p: RING_ROOM, m: -RING_ROOM },
  inset: { p: RING_ROOM },
  line: { absolute: true, start: 0, end: 0, h: LINE_H - LINE_GAP },
});

interface SlidingListProps<T> extends ListPlace {
  data: readonly T[];
  renderLine: (item: T, at: number) => ReactElement;
}

interface LinesProps<T> extends Pick<SlidingListProps<T>, 'data' | 'renderLine'> {
  strip: Strip;
  isMounted: (place: number) => boolean;
  onEnter: () => void;
}

function Lines<T>(props: Readonly<LinesProps<T>>) {
  const { data, renderLine, strip, isMounted, onEnter } = props;
  return (
    <GlideView y={-strip.offset} ms={SLIDE_MS} easing={ease.out} still={strip.still}>
      <FocusColumn style={{ height: data.length * LINE_H }}>
        {data.map((item, at) =>
          isMounted(at) ? (
            // oxlint-disable-next-line react/no-array-index-key -- the index IS the identity here - it is the place in the list.
            <Box key={at} style={[s.line, { top: at * LINE_H }]}>
              <FocusPlace at={at} onEnter={onEnter}>
                {renderLine(item, at)}
              </FocusPlace>
            </Box>
          ) : null,
        )}
      </FocusColumn>
    </GlideView>
  );
}

/** Lines one under the other, sliding under the remote a line at a time, and as far as a wheel or a
 *  finger takes them. Only those around the ones on screen are mounted, so a list of hundreds costs
 *  what a short one does. */
export function SlidingList<T>({ data, renderLine, ...place }: Readonly<SlidingListProps<T>>) {
  const isStill = useReducedMotion();
  const { scroll, isFar, ...lines } = useListTravel(data.length, place);
  const surface = useRef<View>(null);
  const height = Math.min(data.length, place.rows) * LINE_H + RING_ROOM * 2;

  return (
    <Box ref={surface} style={[s.window, { height }]}>
      <StripScroller axis="y" {...scroll} surface={surface} inset={s.inset}>
        {({ offset: at, still }) => {
          const strip = { offset: at, still: isStill || isFar || still };
          return <Lines {...{ data, renderLine, strip }} {...lines} />;
        }}
      </StripScroller>
    </Box>
  );
}
