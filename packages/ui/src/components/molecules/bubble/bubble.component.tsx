import { Children, type ReactNode } from 'react';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { useSv } from '#ui/core';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partContext } from '#ui/lib/parts/part-context';
import { partsOf, sortParts } from '#ui/lib/parts/parts';
import { type MessageSide, useMessageSide } from '#ui/components/molecules/message';
import { type BubbleVariant, bubbleVariants } from './bubble-variants';

const EDGE = { start: 'flex-start', end: 'flex-end' } as const;

const OVERLAP = 10;

const PARTS = {};

const [BubbleContext, useBubble] = partContext<object>('Bubble.Root');

interface BubbleRootProps {
  /** The bubble's treatment. Defaults to `primary`. */
  variant?: BubbleVariant;
  /** The side of the conversation, defaulting to the enclosing <Message.Root>'s,
   *  then to `start`. */
  align?: MessageSide;
  /** Given, the bubble is one focus stop that runs it: a suggested reply. */
  onPress?: () => void;
  /** A destination outside the app: the bubble is a link to it. */
  href?: string;
  /** Names a pressable bubble and draws nothing; defaults to its plain text. */
  label?: string;
  /** What the bubble says. A string is set in the treatment's colour; a
   *  <Bubble.Reactions> is pinned to an edge wherever it is written. */
  children: ReactNode;
}

function phrases(children: ReactNode, set: (text: string | number) => ReactNode): ReactNode {
  return Children.map(children, (child) =>
    typeof child === 'string' || typeof child === 'number' ? set(child) : child,
  );
}

function Still({ variant, children }: Readonly<{ variant: BubbleVariant; children: ReactNode }>) {
  const slots = useSv(bubbleVariants)({ variant });
  return (
    <Box style={slots.root}>
      {phrases(children, (text) => (
        <Text style={slots.text}>{text}</Text>
      ))}
    </Box>
  );
}

function Surface({
  variant,
  onPress,
  href,
  label,
  children,
}: Readonly<Omit<BubbleRootProps, 'align'> & { variant: BubbleVariant }>) {
  if (onPress === undefined && href === undefined) {
    return <Still variant={variant}>{children}</Still>;
  }
  return (
    <Focusable
      onPress={onPress}
      href={href}
      role={href === undefined ? 'button' : 'link'}
      label={label ?? nameOf(children)}
      sv={bubbleVariants}
      vars={{ variant }}
    >
      {(state) => phrases(children, (text) => <Text style={state.slots.text}>{text}</Text>)}
    </Focusable>
  );
}

function Root({ variant = 'primary', align, children, ...press }: Readonly<BubbleRootProps>) {
  const conversation = useMessageSide();
  const side = align ?? conversation ?? 'start';
  const [reactions, content] = sortParts(children, Reactions);
  const above = partsOf(reactions, Reactions).filter((row) => row.props.side === 'top');
  const below = partsOf(reactions, Reactions).filter((row) => row.props.side !== 'top');
  const ghost = variant === 'ghost';
  return (
    <BubbleContext value={PARTS}>
      <Box self={ghost ? 'stretch' : EDGE[side]} maxW={ghost ? undefined : '80%'}>
        {above}
        <Surface variant={variant} {...press}>
          {content}
        </Surface>
        {below}
      </Box>
    </BubbleContext>
  );
}

interface BubbleReactionsProps {
  /** The edge it overlaps. Defaults to `bottom`. */
  side?: 'top' | 'bottom';
  /** Where along that edge. Defaults to `end`. */
  align?: 'start' | 'end';
  /** Given, the row is announced once by this name, as one image, and its glyphs
   *  are not read one by one. Leave it off for a row of controls. */
  label?: string;
  /** Glyphs, a count such as `+2`, or buttons. */
  children: ReactNode;
}

const PILL: Readonly<BoxProps> = {
  row: true,
  align: 'center',
  gap: 2,
  mx: 10,
  z: 1,
  px: 6,
  py: 2,
  radius: 'pill',
  bg: 'surface2',
  border: 'border',
};

function facesOf(children: ReactNode) {
  return phrases(children, (text) => (
    <Text variant="meta" color="textMuted">
      {text}
    </Text>
  ));
}

/** The reactions to a bubble, overlapping one of its edges: a few glyphs, or the
 *  quick actions it offers. Room for them is kept in the flow, so nothing under
 *  the bubble is covered. */
function Reactions({
  side = 'bottom',
  align = 'end',
  label,
  children,
}: Readonly<BubbleReactionsProps>) {
  useBubble('Reactions');
  const top = side === 'top';
  const faces = facesOf(children);
  return (
    <Box
      {...PILL}
      self={EDGE[align]}
      mt={top ? 0 : -OVERLAP}
      mb={top ? -OVERLAP : 0}
      asChild={label === undefined}
      role={label === undefined ? undefined : 'img'}
      accessibilityLabel={label}
    >
      {label === undefined ? <FocusRegion>{faces}</FocusRegion> : faces}
    </Box>
  );
}

/** Consecutive bubbles from one sender, set closer than separate messages. Each
 *  keeps its own `align`. */
function Group({ children }: Readonly<{ children: ReactNode }>) {
  return <Box gap={4}>{children}</Box>;
}

/**
 * One framed piece of a conversation: a message, a quoted reply, a suggestion.
 * It sizes to what it says, up to 80% of the row, and a `ghost` bubble takes the
 * whole row.
 *
 * ```tsx
 * <Bubble.Root variant="muted">
 *   I checked the registry output and removed the stale route.
 *   <Bubble.Reactions label="Reaction: thumbs up">
 *     <Icon name="thumb-up" size={16} />
 *   </Bubble.Reactions>
 * </Bubble.Root>
 * ```
 */
const Bubble = { Root, Group, Reactions };

export type { BubbleReactionsProps, BubbleRootProps };
export { Bubble };
