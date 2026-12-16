import { type ReactNode, type RefObject, useCallback, useRef } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native';
import { style as staticStyle } from '#ui/core';
import { RING_ROOM } from '#ui/core/tokens';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import {
  type Anchor,
  PageScrollContext,
  RailScrollContext,
  RowContext,
} from '#ui/lib/scroll/reveal-contexts';
import {
  type ScrollAxis,
  type ScrollExtent,
  scrollPoint,
  useScrollExtent,
} from '#ui/lib/scroll/use-scroll-extent.hook';
import { bandOffset } from '#ui/lib/scroll/scroll-offsets';

interface FocusScrollViewProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Scrolls sideways, as the rail its controls ask to be shown by. */
  horizontal?: boolean;
  /** Filled with the ScrollView, for a caller that scrolls it too. */
  scrollRef?: RefObject<ScrollView | null>;
  /** Told the offset, the viewport and the content, in px, after every scroll
   *  and every resize. */
  onExtent?: (extent: Readonly<ScrollExtent>) => void;
}

const GROW = staticStyle({ flexGrow: 1 });

const ignore = () => {};

function follow(
  box: { top: number; size: number },
  extent: ScrollExtent,
  scroll: (to: number) => void,
) {
  const { offset, viewport, content } = extent;
  const next = bandOffset({ ...box, current: offset, margin: RING_ROOM, viewport, content });
  if (next !== offset) {
    extent.offset = next;
    scroll(next);
  }
}

function along(axis: ScrollAxis, layout: readonly [number, number, number, number]) {
  const [left, top, width, height] = layout;
  return axis === 'x' ? { top: left, size: width } : { top, size: height };
}

interface RevealRefs {
  inner: RefObject<View | null>;
  extent: RefObject<ScrollExtent>;
  scroller: RefObject<ScrollView | null>;
}

function useRevealIn({ inner, extent, scroller }: RevealRefs, axis: ScrollAxis) {
  const reduced = useReducedMotion();
  const showing = useRef<Anchor | null>(null);
  const waiting = useRef(false);
  const reveal = useCallback(
    (anchor: Anchor) => {
      showing.current = anchor;
      const content = inner.current;
      const { viewport, content: length } = extent.current;
      waiting.current = viewport === 0 || length === 0;
      if (!anchor.current || !content || waiting.current) {
        return;
      }
      const scroll = (to: number) => {
        scroller.current?.scrollTo({ ...scrollPoint(axis, to), animated: !reduced });
      };
      anchor.current.measureLayout(
        content,
        (...layout) => follow(along(axis, layout), extent.current, scroll),
        ignore,
      );
    },
    [axis, extent, inner, scroller, reduced],
  );
  return { showing, waiting, reveal };
}

function useReveal(
  axis: ScrollAxis,
  { scrollRef, onExtent }: Pick<FocusScrollViewProps, 'scrollRef' | 'onExtent'>,
) {
  const pointerDriving = usePointerDriving();
  const inner = useRef<View>(null);
  const extent = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });
  const own = useRef<ScrollView>(null);
  const scroller = scrollRef ?? own;
  const { showing, waiting, reveal } = useRevealIn({ inner, extent, scroller }, axis);
  const again = () => {
    if (showing.current && (waiting.current || !pointerDriving())) {
      reveal(showing.current);
    }
    onExtent?.(extent.current);
  };
  const handlers = useScrollExtent(axis, extent, again);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    handlers.onScroll(event);
    onExtent?.(extent.current);
  };
  return { scroller, inner, reveal, handlers: { ...handlers, onScroll } };
}

function Reveals({
  axis,
  reveal,
  children,
}: Readonly<{ axis: ScrollAxis; reveal: (anchor: Anchor) => void; children: ReactNode }>) {
  if (axis === 'x') {
    return <RailScrollContext value={reveal}>{children}</RailScrollContext>;
  }
  return (
    <PageScrollContext value={reveal}>
      <RailScrollContext value={null}>
        <RowContext value={null}>{children}</RowContext>
      </RailScrollContext>
    </PageScrollContext>
  );
}

/**
 * A surface's scrolling band. Touch, a wheel and a pointer scroll it as they
 * scroll any `ScrollView`; the focus scrolls it too, by just as far as showing
 * the focused control whole takes. What asks to be shown before the band is
 * measured is shown once it is, whatever drives the screen. Whatever it holds asks it alone to be shown,
 * never a page or a rail behind the surface. A `horizontal` band is a rail to
 * what it holds, so the page around it still brings its row into view.
 */
export function FocusScrollView({
  children,
  style,
  contentContainerStyle,
  horizontal = false,
  scrollRef,
  onExtent,
}: Readonly<FocusScrollViewProps>) {
  const axis = horizontal ? 'x' : 'y';
  const { scroller, inner, reveal, handlers } = useReveal(axis, { scrollRef, onExtent });
  return (
    <Reveals axis={axis} reveal={reveal}>
      <ScrollView
        ref={scroller}
        horizontal={horizontal}
        style={style}
        contentContainerStyle={GROW}
        nestedScrollEnabled
        scrollEventThrottle={16}
        {...handlers}
      >
        <View ref={inner} style={contentContainerStyle}>
          {children}
        </View>
      </ScrollView>
    </Reveals>
  );
}
