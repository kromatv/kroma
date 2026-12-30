import { NavigatorNode, type NodeHandle } from '@kromatv/spatial-nav/react';
import {
  Activity,
  type Context,
  type ReactNode,
  type Ref,
  type RefObject,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { StyleProp, View, ViewStyle } from 'react-native';
import { FocusLiftView } from '#ui/lib/focus/focus-lift';
import { ringRoom } from '#ui/lib/focus-ring/scroll-ring-room';
import { useAxisOffset } from '#ui/lib/scroll/axis-offset.hook';
import { useAxisReveal } from '#ui/lib/scroll/axis-reveal.hook';
import { EdgeWatchContext } from '#ui/lib/scroll/edge-watch';
import {
  type Anchor,
  PageScrollContext,
  RailScrollContext,
  RowContext,
} from '#ui/lib/scroll/reveal-contexts';
import { usePageTurn } from '#ui/lib/scroll/page-turn.hook';
import { createPageTurns, PageTurnsContext } from '#ui/lib/scroll/page-turns';
import { QUIET_SCROLLER } from '#ui/lib/scroll/quiet-scroller';
import type { Reveal } from '#ui/lib/scroll/reveal-offset';
import { ScrollPositionContext } from '#ui/lib/scroll/scroll-position';
import { ScrolledReport } from '#ui/lib/scroll/scrolled-report';
import { useScrolledReport } from '#ui/lib/scroll/scrolled-report.hook';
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
  const { scroller, inner, extent, reveal, onMove, watch, handlers } = useAxisReveal({
    axis,
    mode,
    lead: leadOf(content),
    offsetFromStart,
  });
  const { position, onScroll, Scroller } = useAxisOffset(axis, {
    inner,
    extentRef: extent,
    onMove,
    onScrolledChange,
  });
  const room = ringRoom({ box: flat(style), content, horizontal: axis === 'x' });
  const around = useContext(EdgeWatchContext);
  const edges = useMemo(() => ({ ...around, [axis]: watch }), [around, axis, watch]);
  const drawn = { edges, position, room, Scroller, handlers: { ...handlers, onScroll } };
  return { scroller, inner, reveal, ...drawn };
}

function AxisScroll({
  axis,
  context: RevealContext,
  children,
  ...props
}: Readonly<AxisScrollProps>) {
  const { scroller, inner, reveal, edges, position, room, Scroller, handlers } = useAxisScroller(
    axis,
    props,
  );
  return (
    <RevealContext value={reveal}>
      <ScrollPositionContext value={axis === 'y' ? position : null}>
        <Scroller
          {...QUIET_SCROLLER}
          {...handlers}
          ref={scroller}
          // React 19 types a ref as nullable; React Native's prop does not.
          innerViewRef={inner as RefObject<View>}
          horizontal={axis === 'x'}
          style={room.box}
          contentContainerStyle={room.content}
        >
          <EdgeWatchContext value={edges}>{children}</EdgeWatchContext>
        </Scroller>
      </ScrollPositionContext>
    </RevealContext>
  );
}

interface FocusPageProps extends FocusScrollProps {
  /** About how tall the first row is, in px, 400 when left out: a row it keeps off the screen waits
   *  until the page has come in. */
  opening?: number;
}

function FocusScroll({ opening, ...props }: Readonly<FocusPageProps>) {
  const report = useScrolledReport(props.onScrolledChange);
  const [turns] = useState(() => createPageTurns({ lead: props.offsetFromStart ?? 0, opening }));
  return (
    <ScrolledReport value={null}>
      <PageTurnsContext value={turns}>
        <AxisScroll {...props} onScrolledChange={report} axis="y" context={PageScrollContext}>
          {/* Rails scroll on their own, so the tile under the focus is the one that shows. */}
          <NavigatorNode spatial>{props.children}</NavigatorNode>
        </AxisScroll>
      </PageTurnsContext>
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

interface FocusSlotProps {
  children: ReactNode;
  /** Its place in the page, from 0 at the top: a row told its own is drawn after those in view
   *  while its `<FocusScreen>` comes in. */
  at?: number;
  onActive?: () => void;
  ref?: Ref<NodeHandle>;
}

/**
 * One row of a page: a place in the navigator's order fixed at first render
 * (rows mount out of visual order), and what the page scrolls to.
 */
function FocusSlot({ children, at, onActive, ref }: Readonly<FocusSlotProps>) {
  const row = useRef<View>(null);
  const { drawn, made, height, reach, onLayout } = usePageTurn(at);
  const active = () => {
    reach();
    onActive?.();
  };
  return (
    <NavigatorNode ref={ref} onActive={active}>
      <RowContext value={row}>
        <FocusLiftView
          ref={row}
          onLayout={onLayout}
          style={drawn ? undefined : { minHeight: height }}
        >
          {at === undefined ? (
            children
          ) : (
            <Activity mode={drawn ? 'visible' : 'hidden'}>{made ? children : null}</Activity>
          )}
        </FocusLiftView>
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

export type { FocusScrollProps, FocusSlotProps };
export { FocusLine, FocusRail, FocusScroll, FocusSlot };
