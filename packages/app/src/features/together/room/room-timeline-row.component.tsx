import type { RoomMessage, RoomMoved } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { formatClock, formatTimecodeMs } from '@kromatv/ui/intl';
import { Box, Bubble, Message, Text } from '@kromatv/ui/kit';
import { MOVE_SAID } from '#app/features/together/room/room-change-said';
import type { MessageRun, TimelineRow } from '#app/features/together/room/timeline-rows';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';

const FACE = 28;
const TINY_FACE = 16;

/** One row of a room's conversation, drawn as the panel shows it. */
export function RoomTimelineRow({ row }: Readonly<{ row: TimelineRow }>) {
  switch (row.kind) {
    case 'time':
      return <TimeCaption atMs={row.atMs} />;
    case 'run':
      return <Run run={row} />;
    default:
      return <ChangeCaption entry={row.entry} />;
  }
}

function TimeCaption({ atMs }: Readonly<{ atMs: number }>) {
  return (
    <Text variant="meta" color="textDim" textAlign="center">
      {formatClock(new Date(atMs))}
    </Text>
  );
}

function ChangeCaption({ entry }: Readonly<{ entry: RoomMoved }>) {
  const t = useT();
  const said = t(MOVE_SAID[entry.move], {
    name: entry.by.name,
    time: formatTimecodeMs(entry.positionMs),
  });
  return (
    <Box row center gap={6}>
      <WatcherAvatar watcher={entry.by} size={TINY_FACE} circle />
      <Text variant="meta" color="textMuted">
        {said}
      </Text>
    </Box>
  );
}

function Run({ run }: Readonly<{ run: MessageRun }>) {
  const last = run.messages.length - 1;
  return (
    <Message.Group>
      {run.messages.map((message, at) =>
        run.mine ? (
          <Mine key={message.id} message={message} />
        ) : (
          <Theirs key={message.id} message={message} first={at === 0} last={at === last} />
        ),
      )}
    </Message.Group>
  );
}

function Mine({ message }: Readonly<{ message: RoomMessage }>) {
  return (
    <Message.Root align="end">
      <Bubble.Root variant="primary">{message.text}</Bubble.Root>
    </Message.Root>
  );
}

interface TheirsProps {
  message: RoomMessage;
  first: boolean;
  last: boolean;
}

function Theirs({ message, first, last }: Readonly<TheirsProps>) {
  return (
    <Message.Root align="start">
      {first ? <Message.Header>{message.by.name}</Message.Header> : null}
      <Message.Media>
        {last ? <WatcherAvatar watcher={message.by} size={FACE} circle /> : null}
      </Message.Media>
      <Bubble.Root variant="secondary">{message.text}</Bubble.Root>
    </Message.Root>
  );
}
