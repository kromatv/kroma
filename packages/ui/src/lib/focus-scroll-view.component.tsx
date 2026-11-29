import { type ReactNode, type RefObject, useCallback, useRef } from 'react';
import { ScrollView, type StyleProp, View, type ViewStyle } from 'react-native';
import { style as staticStyle } from '#ui/core';
import { RING_ROOM } from '#ui/core/tokens';
import { usePointerDriving } from '#ui/lib/input-source';
import { useReducedMotion } from '#ui/lib/reduced-motion.hook';
import {
  type Anchor,
  PageScrollContext,
  RailScrollContext,
  RowContext,
} from '#ui/lib/reveal-contexts';
import {
  type ScrollAxis,
  type ScrollExtent,
  scrollPoint,
  useScrollExtent,
} from '#ui/lib/use-scroll-extent.hook';
import { bandOffset } from '#ui/lib/scroll-offsets';

interface FocusScrollViewProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Scrolls sideways, as the rail its controls ask to be shown by. */
  horizontal?: boolean;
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

function useRevealIn(
  inner: RefObject<View | null>,
  extent: RefObject<ScrollExtent>,
  axis: ScrollAxis,
) {
  const reduced = useReducedMotion();
  const scroller = useRef<ScrollView>(null);
  const showing = useRef<Anchor | null>(null);
  const reveal = useCallback(
    (anchor: Anchor) => {
      showing.current = anchor;
      const content = inner.current;
      if (!anchor.current || !content || extent.current.viewport === 0) {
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
    [axis, extent, inner, reduced],
  );
  return { scroller, showing, reveal };
}

function useReveal(axis: ScrollAxis) {
  const pointerDriving = usePointerDriving();
  const inner = useRef<View>(null);
  const extent = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });
  const { scroller, showing, reveal } = useRevealIn(inner, extent, axis);
  const again = () => {
    if (showing.current && !pointerDriving()) {
      reveal(showing.current);
    }
  };
  const handlers = useScrollExtent(axis, extent, again);
  return { scroller, inner, reveal, handlers };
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
 * the focused control whole takes. Whatever it holds asks it alone to be shown,
 * never a page or a rail behind the surface. A `horizontal` band is a rail to
 * what it holds, so the page around it still brings its row into view.
 */
export function FocusScrollView({
  children,
  style,
  contentContainerStyle,
  horizontal = false,
}: Readonly<FocusScrollViewProps>) {
  const axis = horizontal ? 'x' : 'y';
  const { scroller, inner, reveal, handlers } = useReveal(axis);
  return (
    <Reveals axis={axis} reveal={reveal}>
      <ScrollView
        ref={scroller}
        horizontal={horizontal}
        style={style}
        contentContainerStyle={GROW}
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
