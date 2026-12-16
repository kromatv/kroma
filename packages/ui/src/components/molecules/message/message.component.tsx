import { useContext, useMemo, type ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import type { ColorToken } from '#ui/core';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { partContext } from '#ui/lib/parts/part-context';
import { sortParts } from '#ui/lib/parts/parts';

/** The side of the conversation a message sits on. */
type MessageSide = 'start' | 'end';

const MEDIA_SIZE = 32;

const MEDIA_GAP = 8;

const EDGE = { start: 'flex-start', end: 'flex-end' } as const;

interface Placement {
  side: MessageSide;
  inset: number;
}

const [MessageContext, useMessage] = partContext<Placement>('Message.Root');

/** The side the enclosing <Message.Root> sits on, or null outside one: what a
 *  bubble or an attachment lines itself up with when it states no side. */
function useMessageSide(): MessageSide | null {
  return useContext(MessageContext)?.side ?? null;
}

interface MessageRootProps {
  /** The side of the conversation: `start` for what others wrote, `end` for the
   *  reader's own. Everything in the message follows it. Defaults to `start`. */
  align?: MessageSide;
  /** A `Media`, a `Header` and a `Footer` are placed wherever they are written;
   *  everything else is the message itself, stacked between them. Only DIRECT
   *  children are sorted. */
  children: ReactNode;
}

function Root({ align = 'start', children }: Readonly<MessageRootProps>) {
  const [media, rest] = sortParts(children, Media);
  const [header, footer, body] = sortParts(rest, Header, Footer);
  const inset = media.length > 0 ? MEDIA_SIZE + MEDIA_GAP : 0;
  const placement = useMemo(() => ({ side: align, inset }), [align, inset]);
  return (
    <MessageContext value={placement}>
      <Box gap={4}>
        {header}
        <Box row align="flex-end" gap={MEDIA_GAP}>
          {align === 'end' ? null : media}
          <Box flex minW={0} gap={8}>
            {body}
          </Box>
          {align === 'end' ? media : null}
        </Box>
        {footer}
      </Box>
    </MessageContext>
  );
}

/** The avatar beside the message, at the foot of its bubbles and clear of its
 *  footer. Sized for a 32 px avatar; left empty, it keeps the message in line
 *  with the ones whose avatar it shares. */
function Media({ children }: Readonly<{ children?: ReactNode }>) {
  useMessage('Media');
  return (
    <Box w={MEDIA_SIZE} align="center">
      {children}
    </Box>
  );
}

type BandPart = 'Header' | 'Footer';

const INK: Record<BandPart, ColorToken> = { Header: 'textMuted', Footer: 'textDim' };

function Band({ part, children }: Readonly<{ part: BandPart; children: ReactNode }>) {
  const { side, inset } = useMessage(part);
  return (
    <Box
      asChild
      row
      wrap
      align="center"
      gap={4}
      self={EDGE[side]}
      ps={side === 'start' ? inset : 0}
      pe={side === 'end' ? inset : 0}
    >
      <FocusRegion>
        {typeof children === 'string' ? (
          <Text variant="meta" color={INK[part]}>
            {children}
          </Text>
        ) : (
          children
        )}
      </FocusRegion>
    </Box>
  );
}

/** Above the message: who wrote it. A string is set as the sender's name. */
function Header({ children }: Readonly<{ children: ReactNode }>) {
  return <Band part="Header">{children}</Band>;
}

/** Under the message, on its side: a delivery or read status, and the message's
 *  own actions. A string is set as the status. */
function Footer({ children }: Readonly<{ children: ReactNode }>) {
  return <Band part="Footer">{children}</Band>;
}

/** Consecutive messages from one sender, stacked closer than separate turns. */
function Group({ children }: Readonly<{ children: ReactNode }>) {
  return <Box gap={4}>{children}</Box>;
}

/**
 * One message of a conversation: the avatar beside it, the sender's name above
 * it and its status under it, on the side of the conversation it belongs to.
 * What it says is written inside, usually a <Bubble.Root>.
 *
 * ```tsx
 * <Message.Root align="end">
 *   <Message.Media>
 *     <Avatar name="Me" size={32} circle />
 *   </Message.Media>
 *   <Bubble.Root>It's a one-line change.</Bubble.Root>
 *   <Message.Footer>Delivered</Message.Footer>
 * </Message.Root>
 * ```
 */
const Message = { Root, Media, Header, Footer, Group };

export type { MessageRootProps, MessageSide };
export { Message, useMessageSide };
