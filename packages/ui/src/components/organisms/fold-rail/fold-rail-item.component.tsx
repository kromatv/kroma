import { type ReactNode, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { FocusRing } from '#ui/components/atoms/focusable';
import { styles } from '#ui/core';
import { useTowardsEnd } from '#ui/lib/language/direction';
import { MovingView } from '#ui/lib/motion/animated-host';
import { trackPages } from '#ui/lib/motion/page-track';
import { useDeliberateHover } from '#ui/lib/pointer/deliberate-hover.hook';
import { BEHIND_PRESS_AREA, PressArea } from '#ui/lib/pointer/press-area.component';
import { canHover, type HoverEvent } from '#ui/lib/pointer/use-hover.hook';
import {
  ItemContext,
  useFold,
  useFoldRail,
  useFoldRailItem,
  useOpenItem,
} from './fold-rail-context.hook';
import { drawnAhead } from './folds';

const GONE_AT = 0.4;
const FOLDED_FROM = 0.55;
const WORDS_SLIDE = 40;

const s = styles({
  item: { absolute: true, top: 0, bottom: 0, start: 0 },
  open: { z: 1 },
  cover: { absolute: true, top: 0, bottom: 0, end: 0 },
  folded: { absolute: true, top: 0, bottom: 0, start: 0 },
  frame: { fill: true, radius: 'lg', overflow: 'hidden' },
});

function Cover({ index }: Readonly<{ index: number }>) {
  const { folds, turnTo } = useFoldRail('Item');
  const point = useDeliberateHover<number>(turnTo);
  const enter = (event: HoverEvent) => {
    if (canHover(event)) {
      point(index);
    }
  };

  return (
    <PressArea
      style={[s.cover, { width: folds.slice }]}
      onPointerEnter={enter}
      onPress={() => turnTo(index)}
    />
  );
}

interface FoldRailItemProps {
  index: number;
  /** The control the item is, with a `Frame` in it. */
  children?: ReactNode;
}

function PlacedItem({ index, children }: Readonly<FoldRailItemProps>) {
  const { folds, turnTo } = useFoldRail('Item');
  const { item } = useFold(index);
  const open = index === useOpenItem('Item');

  const place = useMemo(() => ({ index }), [index]);

  return (
    <ItemContext value={place}>
      <MovingView
        style={[s.item, open && s.open, { width: folds.open, transform: [{ translateX: item }] }]}
        pointerEvents="box-none"
      >
        <Box fill pointerEvents={open ? 'auto' : BEHIND_PRESS_AREA} onFocus={() => turnTo(index)}>
          {children}
        </Box>
        {open ? null : <Cover index={index} />}
      </MovingView>
    </ItemContext>
  );
}

/** One item. Its control answers a press while it is open. Before that, a press, a pointer or the focus opens it.
 *  It is drawn once the row comes near it, and stays. */
export function Item({ index, children }: Readonly<FoldRailItemProps>) {
  const { folds } = useFoldRail('Item');
  const near = index <= useOpenItem('Item') + drawnAhead(folds);
  const [drawn, setDrawn] = useState(near);
  if (near && !drawn) {
    setDrawn(true);
  }
  return drawn ? <PlacedItem index={index}>{children}</PlacedItem> : null;
}

interface FoldRailFrameProps {
  /** Light the focus ring while this is true too, for a hover the control tracks itself. */
  lit?: boolean;
  /** A `Picture`, what covers it while it is `Folded`, and the `Shade` and the `Words` over it. */
  children?: ReactNode;
}

/** What is seen of an item, cut to the width it is folded to. It carries the control's focus ring. */
export function Frame({ lit, children }: Readonly<FoldRailFrameProps>) {
  const { index } = useFoldRailItem('Frame');
  const { cut } = useFold(index);

  return (
    <FocusRing lit={lit} style={s.frame}>
      <MovingView style={[s.frame, { transform: [{ translateX: cut }] }]}>{children}</MovingView>
    </FocusRing>
  );
}

/** The picture of an item, its middle kept in the middle of what is seen of it. */
export function Picture({ children }: Readonly<{ children: ReactNode }>) {
  const { index } = useFoldRailItem('Picture');
  const { picture } = useFold(index);

  return (
    <MovingView style={[StyleSheet.absoluteFill, { transform: [{ translateX: picture }] }]}>
      {children}
    </MovingView>
  );
}

/** What an item shows while it is folded, in place of its picture. It fills what is seen of the item on the way. */
export function Folded({ children }: Readonly<{ children: ReactNode }>) {
  const { at, folds } = useFoldRail('Folded');
  const { index } = useFoldRailItem('Folded');
  const { folded, cover } = useFold(index);
  const corners = [-2, -1, -FOLDED_FROM, 0, FOLDED_FROM, 1, 2].map((by) => index + by);
  const opacity = trackPages(at, corners, (page) => {
    const away = Math.min(1, Math.abs(index - page));
    return Math.max(0, (away - FOLDED_FROM) / (1 - FOLDED_FROM));
  });

  return (
    <MovingView
      style={[
        s.folded,
        { width: folds.slice, opacity, transform: [{ translateX: folded }, { scale: cover }] },
      ]}
    >
      {children}
    </MovingView>
  );
}

function useGoing(part: string) {
  const { at } = useFoldRail(part);
  const { index } = useFoldRailItem(part);
  const corners = [index - 1, index - GONE_AT, index, index + GONE_AT, index + 1];
  return (valueAt: (away: number) => number) =>
    trackPages(at, corners, (page) => valueAt(Math.min(1, Math.abs(index - page) / GONE_AT)));
}

/** What darkens the picture of an item under its words. It fades with them and stays in place. */
export function Shade({ children }: Readonly<{ children: ReactNode }>) {
  const going = useGoing('Shade');

  return (
    <MovingView
      style={[StyleSheet.absoluteFill, { opacity: going((away) => 1 - away) }]}
      pointerEvents="none"
    >
      {children}
    </MovingView>
  );
}

/** What is written over an item while it is open. */
export function Words({ children, style }: Readonly<Pick<BoxProps, 'children' | 'style'>>) {
  const going = useGoing('Words');
  const along = useTowardsEnd(1);
  const opacity = going((away) => 1 - away);
  const translateX = going((away) => along * away * WORDS_SLIDE);

  return (
    <MovingView
      style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateX }] }]}
      pointerEvents="none"
    >
      <Box fill style={style}>
        {children}
      </Box>
    </MovingView>
  );
}

export type { FoldRailFrameProps, FoldRailItemProps };
