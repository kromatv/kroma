import type { UserId } from '@kromatv/client/accounts';
import type { RoomMember } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, MessageScroller, Text } from '@kromatv/ui/kit';
import { RoomFaceStack } from '#app/features/together/room/room-face.component';
import { RoomTimelineRow } from '#app/features/together/room/room-timeline-row.component';
import { timelineRows } from '#app/features/together/room/timeline-rows';
import { useRoomChat } from '#app/features/together/room/use-room-chat.hook';

const EMPTY_FACE = 52;

interface RoomConversationProps {
  session: RoomSession;
  members: readonly RoomMember[];
  viewer: UserId | null;
}

/** What happened in the room of `session` while the person watched, newest at
 *  the foot and followed as it grows: messages in runs, the room's changes and
 *  the reactions. Before anything, the faces of who is here and a nudge. */
export function RoomConversation({ session, members, viewer }: Readonly<RoomConversationProps>) {
  const t = useT();
  const { entries } = useRoomChat(session);
  if (entries.length === 0) {
    return <Quiet members={members} />;
  }
  return (
    <MessageScroller.Root autoScroll label={t('together.messages')}>
      {timelineRows(entries, viewer).map((row) => (
        <MessageScroller.Item key={row.id} id={row.id}>
          <RoomTimelineRow row={row} />
        </MessageScroller.Item>
      ))}
    </MessageScroller.Root>
  );
}

function Quiet({ members }: Readonly<{ members: readonly RoomMember[] }>) {
  const t = useT();
  return (
    <Box flex center gap={16} px={40}>
      <RoomFaceStack members={members} size={EMPTY_FACE} />
      <Box gap={6}>
        <Text variant="cardTitle" color="text" textAlign="center">
          {t('together.noMessages')}
        </Text>
        <Text variant="meta" color="textMuted" textAlign="center">
          {t('together.panel.emptyHint')}
        </Text>
      </Box>
    </Box>
  );
}
