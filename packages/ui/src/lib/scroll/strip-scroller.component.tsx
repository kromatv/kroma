import { useEffect, useState } from 'react';
import { ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { styles } from '#ui/core';
import { useDirection } from '#ui/lib/language/direction';
import { scrollersTurn } from '#ui/lib/pointer/wheel-host';
import { QUIET_SCROLLER } from './quiet-scroller';
import { held, type StripScrollerProps } from './strip-scroller-types';
import type { ScrollAxis } from './use-scroll-extent.hook';

// Past the glide of the last press, which a commit in between would slow down.
const RESTS_AFTER_MS = 240;

const CLOSE_PX = 0.5;

/** Where the scroller was last put, and the content inside it, which its offset cancels out. */
interface Stand {
  offset: number;
  content: number;
  turn: number;
}

const pointAt = (axis: ScrollAxis, { offset, turn }: Stand) =>
  // The other axis has nowhere to go: `turn` makes a place it was already put at a new one.
  axis === 'x' ? { x: offset, y: turn } : { x: turn, y: offset };

const shiftOf = (axis: ScrollAxis, by: number) =>
  axis === 'x' ? [{ translateX: by }] : [{ translateY: by }];

const lengthOf = (axis: ScrollAxis, length: number) =>
  axis === 'x' ? { width: length } : { height: length };

/**
 * The strip keeps the translation the focus gives it, inside a scroller only a hand moves. What the
 * hand travelled is taken off the next translation, and once the strip rests the scroller is put
 * where the strip is, so that it stops where the strip ends.
 */
function useStand({ axis, offset, reach, onTravel }: Readonly<StripScrollerProps>) {
  const [stand, setStand] = useState<Stand>({ offset: 0, content: 0, turn: 0 });
  const [travelled, setTravelled] = useState(0);
  const strip = offset - travelled;

  useEffect(() => {
    if (strip === stand.content) {
      return undefined;
    }
    const settle = () => setStand(({ turn }) => ({ offset, content: strip, turn: turn + 1 }));
    const timer = setTimeout(settle, RESTS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [offset, strip, stand.content]);

  const moveTo = (scrolled: number) => {
    const next = scrolled - stand.content;
    if (Math.abs(next - travelled) < CLOSE_PX) {
      return;
    }
    setTravelled(next);
    onTravel(held(strip + next, reach));
  };
  const furthest = Math.max(reach, stand.content + travelled);
  return { strip, content: stand.content, from: pointAt(axis, stand), furthest, moveTo };
}

function TurnedStrip(props: Readonly<StripScrollerProps>) {
  const { axis, inset, children } = props;
  const [room, setRoom] = useState(0);
  const { strip, content, from, furthest, moveTo } = useStand(props);
  const measure = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    setRoom(axis === 'x' ? layout.width : layout.height);
  const wide = axis === 'x' && room > 0 ? { width: room } : null;
  return (
    <ScrollView
      {...QUIET_SCROLLER}
      horizontal={axis === 'x'}
      style={s.fill}
      contentContainerStyle={lengthOf(axis, room + furthest)}
      contentOffset={from}
      onLayout={measure}
      onScroll={({ nativeEvent }) => moveTo(nativeEvent.contentOffset[axis])}
    >
      <View style={[inset, wide, { transform: shiftOf(axis, content) }]}>
        {children({ offset: strip, still: false })}
      </View>
    </ScrollView>
  );
}

/** Lets a hand move a strip the focus moves by a translation. */
export function StripScroller(props: Readonly<StripScrollerProps>) {
  const mirrored = useDirection() === 'rtl' && props.axis === 'x';
  return scrollersTurn(props.axis) && !mirrored ? (
    <TurnedStrip {...props} />
  ) : (
    props.children({ offset: props.offset, still: false })
  );
}

const s = styles({ fill: { fill: true } });
