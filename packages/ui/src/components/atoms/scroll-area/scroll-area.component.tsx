import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusScrollView } from '#ui/lib/scroll/focus-scroll-view.component';
import type { ScrollAxis } from '#ui/lib/scroll/use-scroll-extent.hook';
import { useKeyScroll } from './use-key-scroll.hook';

type ScrollOrientation = 'vertical' | 'horizontal';

interface ScrollAreaProps extends Omit<BoxProps, 'children'> {
  /** Defaults to `vertical`. */
  orientation?: ScrollOrientation;
  /** The area itself is one focus stop, and the arrow keys along it scroll it,
   *  for content with no control in it that a D-pad could not reach otherwise.
   *  Left off, the controls inside take the focus and the area follows it. */
  focusable?: boolean;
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
  label,
  children,
  ...frame
}: Readonly<ScrollAreaProps>) {
  const s = useStyles(sDefinition);
  const axis = AXIS[orientation];
  if (focusable) {
    return (
      <KeyedArea axis={axis} label={label} frame={frame}>
        {children}
      </KeyedArea>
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

interface KeyedAreaProps {
  axis: ScrollAxis;
  label: string | undefined;
  frame: Omit<BoxProps, 'children'>;
  children: ReactNode;
}

function KeyedArea({ axis, label, frame, children }: Readonly<KeyedAreaProps>) {
  const s = useStyles(sDefinition);
  const { scroller, onKey, handlers } = useKeyScroll(axis);
  return (
    <Box asChild {...frame} overflow="hidden">
      <Focusable
        label={label}
        // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `summary` as the ARIA `region`.
        role="summary"
        ring="inside"
        onKey={onKey}
      >
        <ScrollView
          ref={scroller}
          horizontal={axis === 'x'}
          style={s.view}
          scrollEventThrottle={16}
          {...handlers}
        >
          {children}
        </ScrollView>
      </Focusable>
    </Box>
  );
}

const sDefinition = styles({ view: { grow: 0, shrink: 1 } });

export type { ScrollAreaProps, ScrollOrientation };
export { ScrollArea };
