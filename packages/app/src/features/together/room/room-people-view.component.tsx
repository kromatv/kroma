import type { Room } from '@kromatv/client/together';
import type { RoomPresence } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Icon, ListRow, Text } from '@kromatv/ui/kit';
import { RoomMembers } from '#app/features/together/room/room-members.component';
import { RoomPanelSubHeader } from '#app/features/together/room/room-panel-header.component';

interface RoomPeopleViewProps {
  session: RoomPresence;
  room: Room;
  title: string;
  onBack: () => void;
  onInvite: () => void;
}

/** Who watches `title` in a room's panel: each person and their status, the
 *  rule that everyone controls the picture, then Invite and Leave. */
export function RoomPeopleView({
  session,
  room,
  title,
  onBack,
  onInvite,
}: Readonly<RoomPeopleViewProps>) {
  const t = useT();
  return (
    <>
      <RoomPanelSubHeader title={t('together.panel.people')} hint={title} onBack={onBack} />
      <Box flex gap={16} p={16}>
        <RoomMembers members={room.members} />
        <RoomNoHost />
        <ListRow.Group size="sm">
          <ListRow.Root icon="user-plus" chevron={false} onPress={onInvite}>
            <ListRow.Label>{t('together.invite')}</ListRow.Label>
          </ListRow.Root>
          <ListRow.Root icon="door-exit" chevron={false} onPress={() => void session.leave()}>
            <ListRow.Label>{t('together.leave')}</ListRow.Label>
          </ListRow.Root>
        </ListRow.Group>
      </Box>
    </>
  );
}

function RoomNoHost() {
  const t = useT();
  return (
    <Box row gap={10} px={4}>
      <Icon name="users" size={16} color="glyph" />
      <Text variant="meta" color="textMuted">
        {t('together.panel.noHost')}
      </Text>
    </Box>
  );
}
