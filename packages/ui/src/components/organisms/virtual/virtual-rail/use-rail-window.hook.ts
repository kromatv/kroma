import { useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';
import { OVERSCAN } from '#ui/components/organisms/virtual/clip';
import { type StyleScope, useStyleScope } from '#ui/core';
import { useDirection } from '#ui/lib/language/direction';
import { fitPitch } from './edge-scroll';
import { type RailMotion, snapRail } from './move-rail';

interface RailBox {
  count: number;
  itemWidth: number;
  scoped: boolean;
  /** The horizontal room inside the row's box that no tile is laid out in. */
  inset: number;
}

// How wide the last row under a root was. The rows of a television span its
// screen, so the next one is drawn at its real width from the start.
const lastRow = new WeakMap<StyleScope, number>();

const widthBefore = ({ scoped, inset }: Readonly<RailBox>, scope: StyleScope) =>
  scoped ? Math.max(0, (lastRow.get(scope) ?? 0) - inset) : 0;

const tilesIn = (width: number, itemWidth: number) => Math.ceil(width / itemWidth) + OVERSCAN;

/** Where a row sits, how wide it is, and how many of its tiles are mounted. */
export function useRailWindow(box: Readonly<RailBox>) {
  const { count, itemWidth, scoped, inset } = box;
  const scope = useStyleScope();
  const dir = useDirection();
  const scroller = useRef<ScrollView | null>(null);
  // The offset is state (the fades render from it) and a ref (a scroll event
  // delivers faster than React commits).
  const at = useRef(0);
  const [offset, setOffset] = useState(0);
  const [width, setWidth] = useState(() => widthBefore(box, scope));
  const measured = useRef(width);
  const [reach, setReach] = useState(() => tilesIn(width, itemWidth));
  // Everything counts in PITCHES. Derived rather than state: a pitch cached at
  // layout goes stale when `itemWidth` changes without a resize, and an off-grid
  // offset is never corrected once it sits inside the margin window.
  const pitch = scoped && width > 0 ? fitPitch(itemWidth, width) : itemWidth;

  const grow = (index: number) => setReach((prev) => Math.max(prev, index));

  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    // The CONTENT strip, not the outer view `onLayout` measures: the tiles are
    // laid out inside `contentStyle`'s horizontal padding, and the width the
    // pitch divides has to be the same box.
    lastRow.set(scope, nativeEvent.layout.width);
    measured.current = Math.max(0, nativeEvent.layout.width - inset);
    setWidth(measured.current);
    grow(tilesIn(measured.current, itemWidth));
  };

  const motion = { scoped, count, pitch, measured, at, scroller, dir, setOffset, grow };
  // Bounded by the data here rather than as it grows, because the data can
  // arrive after the row has already reached past it.
  return { motion, measure, offset, width, mounted: Math.min(count, reach + 1) };
}

/** Keeps the row on its grid when its pitch, its length or its direction changes. */
export function useRailGrid({ count, pitch, dir, at, measured, scroller, setOffset }: RailMotion) {
  useEffect(() => {
    snapRail({ count, pitch, dir, at, measured, scroller, setOffset });
  }, [count, pitch, dir, at, measured, scroller, setOffset]);
}
