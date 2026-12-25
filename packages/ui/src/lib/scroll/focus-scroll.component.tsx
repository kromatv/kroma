// <FocusScroll> and <FocusSlot>: the page, scrolled by the focus, one ROW at a
// time. A control that is in no row is its own row.

import { NavigatorNode } from '@kromatv/spatial-nav/react';
import { type Context, type ReactNode, type RefObject, useContext, useRef } from 'react';
import type { StyleProp, View, ViewStyle } from 'react-native';
import { FocusLiftView } from '#ui/lib/focus/focus-lift';
import { ringRoom } from '#ui/lib/focus-ring/scroll-ring-room';
import { WEB } from '#ui/lib/platform';
import { useAxisOffset } from '#ui/lib/scroll/axis-offset.hook';
import { useAxisReveal } from '#ui/lib/scroll/axis-reveal.hook';
import {
  type Anchor,
  PageScrollContext,
  RailScrollContext,
  RowContext,
} from '#ui/lib/scroll/reveal-contexts';
import type { Reveal } from '#ui/lib/scroll/reveal-offset';
import { ScrollPositionContext } from '#ui/lib/scroll/scroll-position';
import { ScrolledReport } from '#ui/lib/scroll/scrolled-report';
import type { ScrollAxis } from '#ui/lib/scroll/use-scroll-extent.hook';
import { flat } from '#ui/lib/style/flat-style';

interface FocusScrollProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  /** Under `start`, where a revealed row rests below the top edge. Under
   *  `nearest`, the room kept between the row and whichever edge it came in
   *  from. */
  offsetFromStart?: number;
  /** `start` (the default) is a television's page: every revealed row comes to
   *  rest at the same height. `nearest` is a list: the page moves only as far
   *  as showing the row whole takes. */
  reveal?: Reveal;
  /** Called when the page leaves or returns to its start. */
  onScrolledChange?: (scrolled: boolean) => void;
}

interface AxisScrollProps extends FocusScrollProps {
  axis: ScrollAxis;
  context: Context<((anchor: Anchor) => void) | null>;
}

function leadOf(content: ViewStyle | undefined): number {
  const padding = content?.paddingTop ?? content?.paddingVertical ?? content?.padding;
  return typeof padding === 'number' ? padding : 0;
}

// A television has no wheel or trackpad, and a view that scrolls by itself there
// is one more thing for the platform to try to focus.
const QUIET = {
  showsVerticalScrollIndicator: false,
  showsHorizontalScrollIndicator: false,
  scrollEventThrottle: 16,
  scrollEnabled: WEB,
};

function useAxisScroller(
  axis: ScrollAxis,
  {
    style,
    contentStyle,
    offsetFromStart = 0,
    reveal: mode = 'start',
    onScrolledChange,
  }: Readonly<Omit<FocusScrollProps, 'children'>>,
) {
  const content = flat(contentStyle);
  const { scroller, inner, extent, reveal, handlers } = useAxisReveal({
    axis,
    mode,
    lead: leadOf(content),
    offsetFromStart,
  });
  const { position, onScroll, Scroller } = useAxisOffset(axis, {
    inner,
    extentRef: extent,
    onScrolledChange,
  });
  const room = ringRoom({ box: flat(style), content, horizontal: axis === 'x' });
  return { scroller, inner, reveal, position, room, Scroller, handlers: { ...handlers, onScroll } };
}

function AxisScroll({
  axis,
  context: RevealContext,
  children,
  ...props
}: Readonly<AxisScrollProps>) {
  const { scroller, inner, reveal, position, room, Scroller, handlers } = useAxisScroller(
    axis,
    props,
  );
  return (
    <RevealContext value={reveal}>
      <ScrollPositionContext value={axis === 'y' ? position : null}>
        <Scroller
          {...QUIET}
          {...handlers}
          ref={scroller}
          // React 19 types a ref as nullable; React Native's prop does not.
          innerViewRef={inner as RefObject<View>}
          horizontal={axis === 'x'}
          style={room.box}
          contentContainerStyle={room.content}
        >
          {children}
        </Scroller>
      </ScrollPositionContext>
    </RevealContext>
  );
}

function FocusScroll(props: Readonly<FocusScrollProps>) {
  const report = useContext(ScrolledReport);
  return (
    <ScrolledReport value={null}>
      <AxisScroll
        {...props}
        onScrolledChange={props.onScrolledChange ?? report ?? undefined}
        axis="y"
        context={PageScrollContext}
      >
        {/* Rails scroll each on their own, so the tile under the focus is the
            one that shows there, not the one a rail was last left on. */}
        <NavigatorNode spatial>{props.children}</NavigatorNode>
      </AxisScroll>
    </ScrolledReport>
  );
}

/**
 * One rail, scrolled sideways by the focus. A rail inside a page leaves both
 * live at once, and a control asks both (see {@link useRevealOnFocusBy}).
 */
function FocusRail(props: Readonly<FocusScrollProps>) {
  return <AxisScroll {...props} axis="x" context={RailScrollContext} />;
}

/**
 * One row of a page: a place in the navigator's order fixed at first render
 * (rows mount out of visual order), and what the page scrolls to.
 */
function FocusSlot({
  children,
  onActive,
}: Readonly<{ children: ReactNode; onActive?: () => void }>) {
  const row = useRef<View>(null);
  return (
    <NavigatorNode onActive={onActive}>
      <RowContext value={row}>
        {/* Adds no layout of its own: a column that stretches its child. */}
        <FocusLiftView ref={row}>{children}</FocusLiftView>
      </RowContext>
    </NavigatorNode>
  );
}

/**
 * One line of a taller row, wrapped in a line-sized scroll anchor inside the
 * slot: no navigator node, no change to the order, finer scroll granularity.
 */
function FocusLine({
  children,
  style,
}: Readonly<{ children: ReactNode; style?: StyleProp<ViewStyle> }>) {
  const row = useRef<View>(null);
  return (
    <RowContext value={row}>
      <FocusLiftView ref={row} style={flat(style)}>
        {children}
      </FocusLiftView>
    </RowContext>
  );
}

export type { FocusScrollProps };
export { FocusLine, FocusRail, FocusScroll, FocusSlot };
