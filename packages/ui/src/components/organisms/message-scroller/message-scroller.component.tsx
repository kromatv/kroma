import { type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { IconButton } from '#ui/components/atoms/icon-button';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusScrollView } from '#ui/lib/scroll/focus-scroll-view.component';
import { partContext } from '#ui/lib/parts/part-context';
import { partsOf, sortParts } from '#ui/lib/parts/parts';
import { useTDefault } from '#ui/services/i18n';
import { useFollow } from './use-follow.hook';

const ROW_GAP = 16;

const [ScrollerContext, useScroller] = partContext<{ behind: boolean; jump: () => void }>(
  'MessageScroller.Root',
);

interface MessageScrollerRootProps {
  /** Follows the end while rows and streamed text arrive, as long as the reader
   *  is there: scrolling away lets go, and `Jump` takes it up again. Off, the
   *  transcript still opens on its newest row, and what arrives after stays out
   *  of view until the reader goes to it. */
  autoScroll?: boolean;
  /** Names the transcript to assistive tech; defaults to the translated
   *  "Messages". */
  label?: string;
  /** Holds the transcript's announcements back while a reply is still
   *  streaming into it. */
  busy?: boolean;
  /** The <MessageScroller.Item>s, oldest first, and a <MessageScroller.Jump>
   *  wherever it is written. Only DIRECT children are read. */
  children: ReactNode;
}

interface LogProps extends Pick<ReturnType<typeof useFollow>, 'scrollRef' | 'onExtent'> {
  label: string;
  busy: boolean;
  children: ReactNode;
}

function Log({ label, busy, scrollRef, onExtent, children }: Readonly<LogProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box flex minH={0} role="log" accessibilityLabel={label} aria-busy={busy}>
      <FocusScrollView scrollRef={scrollRef} onExtent={onExtent} style={s.view}>
        <Box gap={ROW_GAP} p={ROW_GAP}>
          {children}
        </Box>
      </FocusScrollView>
    </Box>
  );
}

function Root({
  autoScroll = false,
  label,
  busy = false,
  children,
}: Readonly<MessageScrollerRootProps>) {
  const t = useTDefault();
  const [jumps, rows] = sortParts(children, Jump);
  const items = partsOf(rows, Item);
  const first = items[0]?.props.id;
  const last = items.at(-1)?.props.id;
  const { scrollRef, onExtent, behind, jump } = useFollow({ autoScroll, first, last });
  const scroller = useMemo(() => ({ behind, jump }), [behind, jump]);
  return (
    <ScrollerContext value={scroller}>
      <Box flex minH={0}>
        <Log
          label={label ?? t('messageScroller.label')}
          busy={busy}
          scrollRef={scrollRef}
          onExtent={onExtent}
        >
          {rows}
        </Log>
        {jumps}
      </Box>
    </ScrollerContext>
  );
}

interface MessageScrollerItemProps {
  /** The row's id, stable for as long as the row exists: what tells older rows
   *  loaded above from new ones arriving below. */
  id: string;
  /** A message, a marker, or any row of the transcript. */
  children: ReactNode;
}

/** One row of the transcript. */
function Item({ children }: Readonly<MessageScrollerItemProps>) {
  useScroller('Item');
  return <Box>{children}</Box>;
}

/** Takes the reader back to the newest row, and follows it again under
 *  `autoScroll`. Shown only while there is something newer out of view, so it
 *  is never a focus stop with nowhere to go. */
function Jump() {
  const { behind, jump } = useScroller('Jump');
  const t = useTDefault();
  if (!behind) {
    return null;
  }
  return (
    <Box absolute start={0} end={0} bottom={12} align="center" pointerEvents="box-none">
      <IconButton
        icon="arrow-down"
        label={t('messageScroller.latest')}
        variant="scrim"
        diameter={36}
        onPress={jump}
      />
    </Box>
  );
}

const sDefinition = styles({ view: { flex: 1 } });

/**
 * The scrolling transcript of a conversation. It opens on the newest row, keeps
 * the reader's place when older rows load above it, follows a reply as it
 * streams in under `autoScroll`, and offers the way back to the newest row once
 * the reader has scrolled away from it. Under a D-pad it scrolls with the focus,
 * onto whatever in the transcript can be pressed. Give it a bounded height: it
 * fills its parent.
 *
 * ```tsx
 * <MessageScroller.Root autoScroll busy={streaming}>
 *   {messages.map((message) => (
 *     <MessageScroller.Item key={message.id} id={message.id}>
 *       <Message.Root align={message.role === 'user' ? 'end' : 'start'}>
 *         <Bubble.Root>{message.text}</Bubble.Root>
 *       </Message.Root>
 *     </MessageScroller.Item>
 *   ))}
 *   <MessageScroller.Jump />
 * </MessageScroller.Root>
 * ```
 */
const MessageScroller = { Root, Item, Jump };

export type { MessageScrollerItemProps, MessageScrollerRootProps };
export { MessageScroller };
