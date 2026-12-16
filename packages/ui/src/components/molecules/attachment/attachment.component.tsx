import { type ReactNode, useContext, useMemo } from 'react';
import { Animated } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { motion } from '#ui/core/tokens';
import { type MessageSide, useMessageSide } from '#ui/components/molecules/message';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { useLoop } from '#ui/lib/motion/loop.hook';
import { partsOf, sortParts } from '#ui/lib/parts/parts';
import {
  AttachmentContext,
  type AttachmentOrientation,
  type AttachmentShape,
  type AttachmentSize,
  type AttachmentState,
  GroupContext,
  SHAPE,
  useAttachment,
} from './attachment-context';
import { Group } from './attachment-group.component';
import { Media } from './attachment-media.component';

const SHIMMER_MS = motion.duration.slow * 4;

const GROUPED_WIDTH = 256;

const EDGE = { start: 'flex-start', end: 'flex-end' } as const;

interface AttachmentRootProps {
  /** Where the upload is. `uploading` and `processing` breathe the title and
   *  announce the attachment busy; `error` turns it to the danger colour.
   *  Defaults to `done`. */
  state?: AttachmentState;
  /** Defaults to `md`. */
  size?: AttachmentSize;
  /** `vertical` sets the `Media` over the name, the card a fixed width.
   *  Defaults to `horizontal`. */
  orientation?: AttachmentOrientation;
  /** A `Media`, a `Title` with its `Subtitle`, the `Actions` and a `Trigger`,
   *  each placed wherever it is written. Only DIRECT children are sorted. */
  children: ReactNode;
}

interface AttachmentTriggerProps {
  /** What pressing the attachment does, and its name to assistive tech:
   *  "Preview research-summary.pdf". */
  label: string;
  onPress?: () => void;
  /** A destination outside the app: the attachment is a link to it. */
  href?: string;
}

interface Placement {
  grouped: boolean;
  side: MessageSide | null;
  vertical: boolean;
}

function selfOf({ grouped, side, vertical }: Placement) {
  if (side !== null) {
    return EDGE[side];
  }
  return grouped || vertical ? 'flex-start' : 'stretch';
}

function Pressed({
  trigger,
  children,
}: Readonly<{ trigger: AttachmentTriggerProps; children: ReactNode }>) {
  const { shape, vertical } = useAttachment('Root');
  return (
    <Box asChild flex={!vertical} radius={shape.radius}>
      <Focusable
        label={trigger.label}
        onPress={trigger.onPress}
        href={trigger.href}
        role={trigger.href ? 'link' : 'button'}
      >
        {children}
      </Focusable>
    </Box>
  );
}

function Face({
  trigger,
  children,
}: Readonly<{ trigger: AttachmentTriggerProps | undefined; children: ReactNode }>) {
  const { shape, vertical } = useAttachment('Root');
  const face = (
    <Box
      row={!vertical}
      align={vertical ? 'stretch' : 'center'}
      gap={shape.gap}
      flex={!vertical}
      minW={0}
    >
      {children}
    </Box>
  );
  return trigger === undefined ? face : <Pressed trigger={trigger}>{face}</Pressed>;
}

function Frame({
  shape,
  vertical,
  children,
}: Readonly<{ shape: AttachmentShape; vertical: boolean; children: ReactNode }>) {
  const grouped = useContext(GroupContext);
  const side = useMessageSide();
  const width = vertical ? shape.width : undefined;
  return (
    <Box
      row={!vertical}
      align={vertical ? 'stretch' : 'center'}
      gap={shape.gap}
      p={shape.pad}
      radius={shape.radius}
      bg="surface2"
      border="border"
      self={selfOf({ grouped, side, vertical })}
      w={grouped && !vertical ? GROUPED_WIDTH : width}
      maxW={side === null ? undefined : '80%'}
      asChild={!vertical}
    >
      {vertical ? children : <FocusRegion>{children}</FocusRegion>}
    </Box>
  );
}

function Root({
  state = 'done',
  size = 'md',
  orientation = 'horizontal',
  children,
}: Readonly<AttachmentRootProps>) {
  const vertical = orientation === 'vertical';
  const shape = SHAPE[size];
  const place = useMemo(() => ({ shape, state, vertical }), [shape, state, vertical]);
  const [media, actions, rest] = sortParts(children, Media, Actions);
  const [triggers, words] = sortParts(rest, Trigger);
  const trigger = partsOf(triggers, Trigger)[0]?.props;
  return (
    <AttachmentContext value={place}>
      <Box aria-busy={state === 'uploading' || state === 'processing'}>
        <Frame shape={shape} vertical={vertical}>
          <Face trigger={trigger}>
            {media}
            <Box flex={!vertical} minW={0} gap={2}>
              {words}
            </Box>
          </Face>
          {actions}
        </Frame>
      </Box>
    </AttachmentContext>
  );
}

/** The attachment's name: its file name. Breathes while it uploads. */
function Title({ children }: Readonly<{ children: string }>) {
  const { shape, state } = useAttachment('Title');
  const busy = state === 'uploading' || state === 'processing';
  const pulse = useLoop('pulse', SHIMMER_MS, busy);
  return (
    <Animated.View style={pulse}>
      <Text variant={shape.title} color={state === 'error' ? 'danger' : 'text'} lines={1}>
        {children}
      </Text>
    </Animated.View>
  );
}

/** The line under the name: its type and size, or how the upload is going. */
function Subtitle({ children }: Readonly<{ children: string }>) {
  const { state } = useAttachment('Subtitle');
  return (
    <Text variant="meta" color={state === 'error' ? 'danger' : 'textDim'} lines={1}>
      {children}
    </Text>
  );
}

/** The attachment's own controls, at its end: remove, retry, download. */
function Actions({ children }: Readonly<{ children: ReactNode }>) {
  const { vertical } = useAttachment('Actions');
  return (
    <Box asChild row align="center" gap={4} self={vertical ? 'flex-end' : undefined}>
      <FocusRegion>{children}</FocusRegion>
    </Box>
  );
}

/** Makes the attachment's picture and name one press target that opens it, a
 *  link or a dialog, while its `Actions` stay focus stops of their own. Draws
 *  nothing of its own. */
function Trigger(_props: Readonly<AttachmentTriggerProps>) {
  useAttachment('Trigger');
  return null;
}

/**
 * A file or a picture on its way into a conversation, or already in it: what it
 * is, its name and size, how its upload is going, and what can be done with it.
 *
 * ```tsx
 * <Attachment.Root>
 *   <Attachment.Media name="file-text" />
 *   <Attachment.Title>sales-dashboard.pdf</Attachment.Title>
 *   <Attachment.Subtitle>PDF · 2.4 MB</Attachment.Subtitle>
 *   <Attachment.Actions>
 *     <IconButton icon="x" label="Remove sales-dashboard.pdf" variant="ghost" diameter={28} />
 *   </Attachment.Actions>
 * </Attachment.Root>
 * ```
 */
const Attachment = { Root, Media, Title, Subtitle, Actions, Trigger, Group };

export type { AttachmentRootProps, AttachmentTriggerProps };
export type { AttachmentMediaProps } from './attachment-media.component';
export type { AttachmentGroupProps } from './attachment-group.component';
export type { AttachmentOrientation, AttachmentSize, AttachmentState } from './attachment-context';
export { Attachment };
