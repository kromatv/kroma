import { useEffect, useRef, useState } from 'react';
import { Dimensions, type LayoutChangeEvent, type ScrollView } from 'react-native';
import { OVERSCAN } from '#ui/components/organisms/virtual/clip';
import { type StyleScope, useStyleScope } from '#ui/core';
import { useDirection } from '#ui/lib/language/direction';
import { fitPitch } from './edge-scroll';
import { type RailMotion, snapRail } from './move-rail';

interface RailBox {
  count: number;
  itemWidth: number;
  scoped: boolean;
  inset: number;
}

// How wide the last row under a root was. The rows of a television span its
// screen, so the next one is drawn at its real width from the start.
const lastRow = new WeakMap<StyleScope, number>();

const widthBefore = ({ scoped, inset }: Readonly<RailBox>, scope: StyleScope) =>
  scoped ? Math.max(0, (lastRow.get(scope) ?? 0) - inset) : 0;

const widthGuessed = ({ inset }: Readonly<RailBox>, scope: StyleScope) =>
  Math.max(0, (lastRow.get(scope) ?? Dimensions.get('window').width) - inset);

const tilesIn = (width: number, itemWidth: number) =>
  Math.max(0, Math.ceil(width / itemWidth)) + OVERSCAN;

/** Where a row sits, how wide it is, and how many of its tiles are mounted. */
export function useRailWindow(box: Readonly<RailBox>) {
  const { count, itemWidth, scoped, inset } = box;
  const scope = useStyleScope();
  const dir = useDirection();
  const scroller = useRef<ScrollView | null>(null);
  // State for the fades, a ref because scroll events come faster than commits.
  const at = useRef(0);
  const [offset, setOffset] = useState(0);
  const [width, setWidth] = useState(() => widthBefore(box, scope));
  const measured = useRef(width);
  const [reach, setReach] = useState(() => tilesIn(widthGuessed(box, scope), itemWidth));
  // Derived, not state: a pitch kept from layout goes stale when `itemWidth` changes without a
  // resize.
  const pitch = scoped && width > 0 ? fitPitch(itemWidth, width) : itemWidth;

  const grow = (index: number) => setReach((prev) => Math.max(prev, index));

  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    // The content strip, not the outer view: the tiles sit inside `contentStyle`'s padding.
    lastRow.set(scope, nativeEvent.layout.width);
    measured.current = Math.max(0, nativeEvent.layout.width - inset);
    setWidth(measured.current);
    grow(tilesIn(measured.current, itemWidth));
  };

  const motion = { scoped, count, pitch, measured, at, scroller, dir, setOffset, grow };
  // Bounded here: the data can arrive after the row has reached past it.
  return { motion, measure, offset, width, mounted: Math.min(count, reach + 1) };
}

/** Keeps the row on its grid when its pitch, its length or its direction changes. */
export function useRailGrid({ count, pitch, dir, at, measured, scroller, setOffset }: RailMotion) {
  useEffect(() => {
    snapRail({ count, pitch, dir, at, measured, scroller, setOffset });
  }, [count, pitch, dir, at, measured, scroller, setOffset]);
}
