import { type ReactNode, useMemo, useState } from 'react';
import { type LayoutChangeEvent, useWindowDimensions } from 'react-native';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { ease } from '#ui/lib/motion/ease';
import { usePageMotion } from '#ui/lib/motion/page-motion.hook';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { FoldRailContext, OpenItemContext } from './fold-rail-context.hook';
import { Folded, Frame, Item, Picture, Shade, Words } from './fold-rail-item.component';

const UNFOLD_MS = 420;
const STRIDE_SHARE = 0.72;

const s = styles({
  root: { overflow: 'hidden', overflowX: 'clip', overflowY: 'clip', touchAction: 'pan-y' },
});

interface FoldRailRootProps extends Omit<BoxProps, 'children' | 'height'> {
  /** How many `Item`s there are. */
  count: number;
  /** The item that is open. */
  page: number;
  /** A swipe opened the item beside the open one, or a pointer, a press or the focus any other. */
  onPageChange: (page: number) => void;
  /** The row stopped, or a finger took hold of it on its way: time to draw what the next turn shows. */
  onRest?: () => void;
  /** How wide the open item is, in px. */
  open: number;
  /** How wide a folded item is, in px. */
  slice: number;
  gap: number;
  /** How tall the items are, in px. The padding of `style` comes on top. */
  height: number;
  children?: ReactNode;
}

function useRoom() {
  const { width: page } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const measure = (event: LayoutChangeEvent) => setMeasured(event.nativeEvent.layout.width);
  return { room: measured || page, measure };
}

/** A row that is as wide as its page: longer than that, it slides along as it is turned. */
function Root(props: Readonly<FoldRailRootProps>) {
  const { count, page, onPageChange, onRest, open, slice, gap, height, style, children, ...box } =
    props;
  const { room, measure } = useRoom();
  const still = useReducedMotion();
  const { at, host, handlers } = usePageMotion({
    page,
    stride: open * STRIDE_SHARE,
    reach: [Math.max(0, page - 1), Math.min(Math.max(0, count - 1), page + 1)],
    glide: { ms: still ? 0 : UNFOLD_MS, easing: ease.out },
    onLetGo: onPageChange,
    onGrab: onRest,
    onRest,
  });
  const turnTo = useStableCallback(onPageChange);
  const state = useMemo(
    () => ({ at, folds: { count, open, slice, gap, room }, turnTo }),
    [at, count, open, slice, gap, room, turnTo],
  );

  return (
    <FoldRailContext value={state}>
      <Box ref={host} {...box} {...handlers} style={[s.root, style]}>
        <Box h={height} onLayout={measure}>
          <OpenItemContext value={page}>{children}</OpenItemContext>
        </Box>
      </Box>
    </FoldRailContext>
  );
}

export type { FoldRailRootProps };

/** A row where one item is open, wide, and the others are folded beside it. */
export const FoldRail = { Root, Item, Frame, Picture, Folded, Shade, Words };
