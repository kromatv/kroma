import {
  type ColorValue,
  type StyleScope,
  sharedStyle,
  styles,
  type TypeRole,
  useStyleScope,
} from '#ui/core';

// Each entry draws its own piece of the rail, because Yoga cannot stretch a line behind a column
// of unequal rows. The Root tells the last one to stop.

import { Children, isValidElement, type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';

import { type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';

/** What an entry is: something that happened (`event`), the state the thing is
 * in right now (`current`), or where the sequence began (`origin`). */
type TimelineTone = 'event' | 'current' | 'origin';

interface Shape {
  title: TypeRole;
  detail: TypeRole;
  rail: number;
  dot: number;
  glyph: number;
  gap: number;
  step: number;
}

const SHAPE: Record<ControlSize, Shape> = {
  sm: { title: 'meta', detail: 'meta', rail: 16, dot: 7, glyph: 13, gap: 4, step: 12 },
  md: { title: 'label', detail: 'meta', rail: 20, dot: 9, glyph: 15, gap: 6, step: 16 },
  tv: { title: 'labelTv', detail: 'metaTv', rail: 30, dot: 13, glyph: 22, gap: 10, step: 24 },
};

const INK: Record<TimelineTone, ColorValue> = {
  event: 'textMuted',
  current: 'accent',
  origin: 'textDim',
};

const WASH = 8;

interface Context {
  shape: Shape;
  last: boolean;
}

const [TimelineContext, useTimeline] = partContext<Context>('Timeline.Root');

interface TimelineRootProps {
  /** How loud the entries read, defaulting to the app's entry size
   *  (`KitProvider`). */
  size?: ControlSize;
  /** The entries, newest first by convention. Only a DIRECT element is counted,
   *  which is what lets the last one stop the rail. */
  children?: ReactNode;
}

const bodyOf = (gap: number, scope: StyleScope) =>
  sharedStyle(`timeline:body:${gap}`, { flex: true, minWidth: 0, ms: gap }, scope);
function Root({ size, children }: Readonly<TimelineRootProps>) {
  const entryDefaults = useEntryDefaults();
  const shape = SHAPE[size ?? entryDefaults.size];
  const items = Children.toArray(children).filter((child) => isValidElement(child));
  const rail = useMemo(
    () => items.map((_, at) => ({ shape, last: at === items.length - 1 })),
    [shape, items],
  );
  return (
    <Box>
      {items.map((child, at) => (
        <TimelineContext key={child.key ?? at} value={rail[at] as Context}>
          {child}
        </TimelineContext>
      ))}
    </Box>
  );
}

interface TimelineItemProps {
  /** The node's face. Defaults to `event`. */
  tone?: TimelineTone;
  /** A glyph in place of the node's dot. */
  icon?: IconName;
  /** What happened, in one line. Anything longer goes in `children`. */
  title?: ReactNode;
  /** The particulars under it: a short revision, a duration, a code. */
  detail?: ReactNode;
  /** Makes the WHOLE entry the control - one D-pad stop and a pointer-sized hit
   *  area - rather than putting a second control inside it. */
  onPress?: () => void;
  /** Names a pressable entry to assistive tech. Defaults to `title` where that
   *  is plain text. */
  label?: string;
  children?: ReactNode;
}

function Item({
  tone = 'event',
  icon,
  title,
  detail,
  onPress,
  label,
  children,
}: Readonly<TimelineItemProps>) {
  const scope = useStyleScope();

  const { shape, last } = useTimeline('Item');
  const body = (
    <>
      {title === undefined ? null : (
        <Text variant={shape.title} lines={2} style={s.title}>
          {title}
        </Text>
      )}
      {detail === undefined ? null : (
        <Text variant={shape.detail} color="textDim">
          {detail}
        </Text>
      )}
      {children}
    </>
  );
  return (
    <Box row pb={last ? 0 : shape.step}>
      <Rail tone={tone} icon={icon} shape={shape} last={last} />
      {/* Without `minW` 0 a long line widens the entry instead of wrapping. */}
      {onPress ? (
        <Focusable
          label={label ?? (typeof title === 'string' ? title : undefined)}
          ring="inside"
          focusScale={1}
          onPress={onPress}
          style={[s.entry, bodyOf(shape.gap, scope)]}
        >
          {body}
        </Focusable>
      ) : (
        <Box flex minW={0} ms={shape.gap} gap={2} px={WASH} py={4}>
          {body}
        </Box>
      )}
    </Box>
  );
}

function Rail({
  tone,
  icon,
  shape,
  last,
}: Readonly<{ tone: TimelineTone; icon?: IconName; shape: Shape; last: boolean }>) {
  return (
    <Box w={shape.rail} shrink={0} align="center">
      <Box h={shape.rail} align="center" justify="center">
        {icon ? (
          <Icon name={icon} size={shape.glyph} color={INK[tone]} />
        ) : (
          <Node tone={tone} size={shape.dot} />
        )}
      </Box>
      {last ? null : <Box flex w={1} mt={3} bg="border" />}
    </Box>
  );
}

function Node({ tone, size }: Readonly<{ tone: TimelineTone; size: number }>) {
  if (tone === 'origin') {
    return <Box w={size} h={size} radius="pill" borderWidth={1.5} border="textDim" />;
  }
  return <Box w={size} h={size} radius="pill" bg={INK[tone]} />;
}

const s = styles({
  entry: {
    gap: 2,
    px: WASH,
    py: 4,
    radius: 'sm',
    ':hover': { bg: 'tint/5' },
    ':focus': { bg: 'tint/8' },
  },
  title: { fontWeight: '600' },
});

/**
 * A sequence of events down a rail.
 *
 * ```tsx
 * <Timeline.Root>
 *   <Timeline.Item tone="current" title="Uncommitted changes" />
 *   <Timeline.Item
 *     icon="git-commit"
 *     title="fix: the range request is clamped"
 *     detail="9db893fe · yesterday"
 *     onPress={open}
 *   />
 *   <Timeline.Item tone="origin" title="Added 27 Jul 2026" />
 * </Timeline.Root>
 * ```
 */
const Timeline = { Root, Item };

export type { TimelineItemProps, TimelineRootProps, TimelineTone };
export { Timeline };
