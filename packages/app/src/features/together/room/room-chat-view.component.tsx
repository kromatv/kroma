import type { Room, Watcher } from '@kromatv/client/together';
import type { RoomPresence } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { RoomComposer } from '#app/features/together/room/room-composer.component';
import { RoomConversation } from '#app/features/together/room/room-conversation.component';
import { RoomMembers } from '#app/features/together/room/room-members.component';
import { RoomPanelHeader } from '#app/features/together/room/room-panel-header.component';
import { RoomReactionRow } from '#app/features/together/room/room-reaction-row.component';

interface RoomChatViewProps {
  session: RoomPresence;
  room: Room;
  me: Watcher;
  kids: boolean;
  onPeople: () => void;
  onInvite: () => void;
}

const sDefinition = styles({ foot: { border: 'border', borderWidth: 0, borderTopWidth: 1 } });

/** The first view of a room's panel: its head, the conversation, then the
 *  reactions and the composer. A Kids profile sees who is here instead of the
 *  conversation, and no composer. */
export function RoomChatView({
  session,
  room,
  me,
  kids,
  onPeople,
  onInvite,
}: Readonly<RoomChatViewProps>) {
  const s = useStyles(sDefinition);
  return (
    <>
      <RoomPanelHeader room={room} onPeople={onPeople} onInvite={onInvite} />
      {kids ? (
        <KidsBody room={room} />
      ) : (
        <RoomConversation session={session} members={room.members} viewer={me.userId} />
      )}
      <Box gap={12} px={16} pt={12} pb={16} style={s.foot}>
        <RoomReactionRow session={session} />
        {kids ? null : <RoomComposer session={session} me={me} />}
      </Box>
    </>
  );
}

function KidsBody({ room }: Readonly<{ room: Room }>) {
  const t = useT();
  return (
    <Box flex gap={16} p={16}>
      <RoomMembers members={room.members} />
      <Box flex center gap={10}>
        <Icon name="message-circle-off" size={24} color="glyph" />
        <Text variant="meta" color="textMuted" textAlign="center">
          {t('together.panel.messagesOff')}
        </Text>
      </Box>
    </Box>
  );
}
