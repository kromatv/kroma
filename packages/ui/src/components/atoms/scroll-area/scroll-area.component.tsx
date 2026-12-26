import { NavigatorNode } from '@kromatv/spatial-nav/react';
import type { ReactNode, Ref } from 'react';
import { ScrollView } from 'react-native';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps, type FocusHandle } from '#ui/components/atoms/focusable';
import { styles } from '#ui/core';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { FocusScrollView } from '#ui/lib/scroll/focus-scroll-view.component';
import { QUIET_SCROLLER } from '#ui/lib/scroll/quiet-scroller';
import type { ScrollAxis } from '#ui/lib/scroll/use-scroll-extent.hook';
import { ScrollThumb, type ScrollThumbProps } from './scroll-thumb.component';
import { useKeyScroll } from './use-key-scroll.hook';

type ScrollOrientation = 'vertical' | 'horizontal';

interface ScrollAreaProps extends Omit<BoxProps, 'children'> {
  /** Defaults to `vertical`. */
  orientation?: ScrollOrientation;
  /** The area itself is one focus stop while it holds more than it shows, and
   *  the arrow keys along it scroll it, for content with no control in it that a
   *  D-pad could not reach otherwise. Left off, the controls inside take the
   *  focus and the area follows it. */
  focusable?: boolean;
  /** Filled while a `focusable` area is a stop, and null while its content fits. */
  focusHandle?: Ref<FocusHandle>;
  /** Names the area to assistive tech. A `focusable` area needs one. */
  label?: string;
  children?: ReactNode;
}

const AXIS: Readonly<Record<ScrollOrientation, ScrollAxis>> = { vertical: 'y', horizontal: 'x' };

/**
 * A region that scrolls what it holds, under the kit's own scrollbar where
 * there is a pointer. The box shorthands size and paint the frame; the content
 * scrolls inside it.
 *
 * ```tsx
 * <ScrollArea focusable label="Tags" h={288} radius="md" border="border">
 *   <Box p={16}>{tags}</Box>
 * </ScrollArea>
 * ```
 */
function ScrollArea({
  orientation = 'vertical',
  focusable = false,
  focusHandle,
  label,
  children,
  ...frame
}: Readonly<ScrollAreaProps>) {
  const axis = AXIS[orientation];
  if (focusable) {
    return (
      <NavigatorNode>
        <KeyedArea axis={axis} label={label} focusHandle={focusHandle} frame={frame}>
          {children}
        </KeyedArea>
      </NavigatorNode>
    );
  }
  return (
    <Box {...frame} overflow="hidden" accessibilityLabel={label}>
      <FocusScrollView horizontal={axis === 'x'} style={s.view}>
        {children}
      </FocusScrollView>
    </Box>
  );
}

interface KeyedAreaProps extends Pick<ScrollAreaProps, 'label' | 'focusHandle'> {
  axis: ScrollAxis;
  frame: Omit<BoxProps, 'children'>;
  children: ReactNode;
}

function KeyedArea({ axis, label, focusHandle, frame, children }: Readonly<KeyedAreaProps>) {
  const { scroller, offset, size, scrolls, onKey, handlers } = useKeyScroll(axis);
  const driven = useInsideFocusScope();
  const view = (
    <ScrollView
      ref={scroller}
      horizontal={axis === 'x'}
      style={s.view}
      scrollEventThrottle={16}
      {...(driven ? QUIET_SCROLLER : null)}
      {...handlers}
    >
      {children}
    </ScrollView>
  );
  if (!scrolls) {
    return (
      <Box {...frame} overflow="hidden" accessibilityRole="summary" accessibilityLabel={label}>
        {view}
      </Box>
    );
  }
  const bar = driven && axis === 'y' ? { offset, ...size } : null;
  return (
    <AreaStop frame={frame} label={label} focusHandle={focusHandle} onKey={onKey} bar={bar}>
      {view}
    </AreaStop>
  );
}

interface AreaStopProps extends Omit<KeyedAreaProps, 'axis'> {
  onKey: FocusableProps['onKey'];
  bar: Omit<ScrollThumbProps, 'lit'> | null;
}

function AreaStop({ frame, bar, children, ...stop }: Readonly<AreaStopProps>) {
  return (
    <Box asChild {...frame} overflow="hidden">
      <Focusable
        {...stop}
        // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `summary` as the ARIA `region`.
        role="summary"
        ring={bar ? false : 'inside'}
      >
        {({ focused }) => (
          <>
            {children}
            {bar ? <ScrollThumb {...bar} lit={focused} /> : null}
          </>
        )}
      </Focusable>
    </Box>
  );
}

const s = styles({ view: { grow: 0, shrink: 1 } });

export type { ScrollAreaProps, ScrollOrientation };
export { ScrollArea };
