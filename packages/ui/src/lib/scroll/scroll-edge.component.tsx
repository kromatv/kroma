import { useContext, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { styles } from '#ui/core';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { EdgeWatchContext } from './edge-watch';
import type { ScrollAxis } from './use-scroll-extent.hook';

interface ScrollEdgeProps {
  /** The way the scroller around goes: `y`, a page, when left out. */
  axis?: ScrollAxis;
  /** A wheel, a trackpad or a finger brought the edge close: draw what comes next. The focus
   *  does not count. */
  onNear: () => void;
}

/**
 * The end of what a list has drawn so far, put after its last item. A list that grows as the focus
 * comes near (see {@link useGrowingCount}) grows by it under a hand too, which leaves the focus
 * where it was.
 */
export function ScrollEdge({ axis = 'y', onNear }: Readonly<ScrollEdgeProps>) {
  const watch = useContext(EdgeWatchContext)[axis];
  const edge = useRef<View>(null);
  const near = useStableCallback(onNear);
  useEffect(() => watch?.(edge, near), [watch, near]);
  return <View ref={edge} style={axis === 'x' ? s.x : s.y} />;
}

const s = styles({
  x: { absolute: true, end: 0, top: 0 },
  y: { absolute: true, bottom: 0, start: 0 },
});
