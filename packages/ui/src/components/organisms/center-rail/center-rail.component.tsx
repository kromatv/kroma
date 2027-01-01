import { type ReactNode, useMemo, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions } from 'react-native';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { useTowardsEnd } from '#ui/lib/language/direction';
import { MovingView } from '#ui/lib/motion/animated-host';
import { ease } from '#ui/lib/motion/ease';
import { usePageMotion } from '#ui/lib/motion/page-motion.hook';
import { trackPages } from '#ui/lib/motion/page-track';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { BEHIND_PRESS_AREA, PressArea } from '#ui/lib/pointer/press-area.component';
import {
  CenterRailContext,
  StandContext,
  trackAway,
  useCenterRail,
  useStand,
} from './center-rail-context';

const TURN_MS = 420;
const BESIDE = { opacity: 0.45, scale: 0.9 } as const;
const WORDS = { goneAt: 0.42, travel: 72 } as const;

const s = styles({
  root: { overflow: 'hidden', overflowX: 'clip', overflowY: 'clip', touchAction: 'pan-y' },
  row: { row: true },
  item: { shrink: 0 },
  over: { absolute: true, top: 0, start: 0, end: 0 },
});

interface CenterRailRootProps extends Omit<BoxProps, 'children' | 'width'> {
  /** How many items there are. */
  count: number;
  /** The item in the middle. */
  page: number;
  /** A swipe brought the item beside it to the middle, or a press or the focus any other. */
  onPageChange: (page: number) => void;
  /** How wide an item is, in px. */
  width: number;
  gap: number;
  /** The `Items`, the `Words` under them, and what stays in place while they move. */
  children?: ReactNode;
}

type Turns = Pick<CenterRailRootProps, 'count' | 'page' | 'onPageChange' | 'width' | 'gap'>;

function useTurning({ count, page, onPageChange, width, gap }: Readonly<Turns>) {
  const still = useReducedMotion();
  const [rested, setRested] = useState(page);
  const rest = () => setRested(page);
  const motion = usePageMotion({
    page,
    stride: width + gap,
    reach: [Math.max(0, page - 1), Math.min(Math.max(0, count - 1), page + 1)],
    glide: { ms: still ? 0 : TURN_MS, easing: ease.out },
    onLetGo: onPageChange,
    onGrab: rest,
    onRest: rest,
  });
  const stand = useMemo(() => ({ page, rested }), [page, rested]);
  return { ...motion, stand };
}

function Root(props: Readonly<CenterRailRootProps>) {
  const { count, page, onPageChange, width, gap, style, children, ...box } = props;
  const [measured, setMeasured] = useState(0);
  const { width: window } = useWindowDimensions();
  const { at, host, handlers, stand } = useTurning({ count, page, onPageChange, width, gap });
  const turnTo = useStableCallback(onPageChange);
  const room = measured || window;
  const state = useMemo(
    () => ({ at, count, width, gap, room, turnTo }),
    [at, count, width, gap, room, turnTo],
  );
  const measure = (event: LayoutChangeEvent) => setMeasured(event.nativeEvent.layout.width);

  return (
    <CenterRailContext value={state}>
      <StandContext value={stand}>
        <Box ref={host} {...box} {...handlers} onLayout={measure} style={[s.root, style]}>
          {children}
        </Box>
      </StandContext>
    </CenterRailContext>
  );
}

function Item({ index, children }: Readonly<{ index: number; children: ReactNode }>) {
  const { at, width, turnTo } = useCenterRail('Items');
  const middle = index === useStand('Items').page;
  const place = { index, reach: 1 };
  const opacity = trackAway(at, place, (away) => 1 - away * (1 - BESIDE.opacity));
  const scale = trackAway(at, place, (away) => 1 - away * (1 - BESIDE.scale));

  return (
    <MovingView
      style={[s.item, { width, opacity, transform: [{ scale }] }]}
      pointerEvents="box-none"
    >
      <Box pointerEvents={middle ? 'auto' : BEHIND_PRESS_AREA} onFocus={() => turnTo(index)}>
        {children}
      </Box>
      {middle ? null : <PressArea style={StyleSheet.absoluteFill} onPress={() => turnTo(index)} />}
    </MovingView>
  );
}

function useDrawn(): number[] {
  const { count, width, gap, room } = useCenterRail('Items');
  const { page, rested } = useStand('Items');
  const beside = Math.ceil(room / 2 / (width + gap));
  const reached = Math.min(count, Math.max(page + beside, rested + beside + 1) + 1);
  const [drawn, setDrawn] = useState(reached);
  if (reached > drawn) {
    setDrawn(reached);
  }
  return Array.from({ length: Math.min(count, drawn) }, (_, index) => index);
}

interface CenterRailItemsProps {
  /** Draws the item `index`, as wide as the row gives it. */
  children: (index: number) => ReactNode;
}

/** The items side by side, the one in the middle whole and the others smaller and dimmer. */
function Items({ children }: Readonly<CenterRailItemsProps>) {
  const { at, width, gap, room } = useCenterRail('Items');
  const along = useTowardsEnd(1);
  const translateX = trackPages(at, [0, 1], (page) => -along * page * (width + gap));

  return (
    <MovingView
      style={[s.row, { gap, paddingHorizontal: (room - width) / 2, transform: [{ translateX }] }]}
      pointerEvents="box-none"
    >
      {useDrawn().map((index) => (
        <Item key={index} index={index}>
          {children(index)}
        </Item>
      ))}
    </MovingView>
  );
}

function Said({ index, children }: Readonly<{ index: number; children: ReactNode }>) {
  const { at } = useCenterRail('Words');
  const along = useTowardsEnd(useReducedMotion() ? 0 : WORDS.travel);
  const opacity = trackAway(at, { index, reach: WORDS.goneAt }, (away) => 1 - away);
  const translateX = trackPages(at, [index, index + 1], (page) => along * (index - page));

  return <MovingView style={{ opacity, transform: [{ translateX }] }}>{children}</MovingView>;
}

interface CenterRailWordsProps extends Omit<BoxProps, 'children'> {
  /** Draws what is written under the item `index`. */
  children: (index: number) => ReactNode;
}

/** What is written under the item in the middle. It leaves with it, and is gone before the next one's comes.
 *  Give it a `minH` that holds the longest, so what follows stays in place. */
function Words({ children, style, ...box }: Readonly<CenterRailWordsProps>) {
  const { count } = useCenterRail('Words');
  const { page, rested } = useStand('Words');
  const near = new Set([rested - 1, rested, rested + 1, page]);
  const said = [...near].filter((index) => index >= 0 && index < count);

  return (
    <Box {...box} style={style} pointerEvents="none">
      {said.map((index) => (
        <Box key={index} style={index === page ? null : s.over} aria-hidden={index !== page}>
          <Said index={index}>{children(index)}</Said>
        </Box>
      ))}
    </Box>
  );
}

export type { CenterRailItemsProps, CenterRailRootProps, CenterRailWordsProps };

/**
 * A row that shows one item at a time, whole and in the middle, the next ones beside it. All of it follows
 * the finger, the words under it too.
 *
 * ```tsx
 * <CenterRail.Root count={films.length} page={page} onPageChange={setPage} width={240} gap={4}>
 *   <CenterRail.Items>{(index) => <Poster film={films[index]} />}</CenterRail.Items>
 *   <CenterRail.Words style={s.words}>{(index) => <Name film={films[index]} />}</CenterRail.Words>
 * </CenterRail.Root>
 * ```
 */
export const CenterRail = { Root, Items, Words };
