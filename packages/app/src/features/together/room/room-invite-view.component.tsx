import type { Room } from '@kromatv/client/together';
import { useT } from '@kromatv/ui';
import { Box, Button, ScrollArea } from '@kromatv/ui/kit';
import { RoomPanelSubHeader } from '#app/features/together/room/room-panel-header.component';
import { ShareRoomButton } from '#app/features/together/room/share-room-button.component';
import { useRoomInvite } from '#app/features/together/room/use-room-invite.hook';
import { PeopleList } from '#app/features/together/people-list.component';
import { PeopleStatus } from '#app/features/together/people-status.component';

/** The people who may still join `room`, in a room's panel, and Invite, which
 *  sends them their invitation and goes back to who is here, or a link to it,
 *  for someone the app cannot tell. */
export function RoomInviteView({ room, onBack }: Readonly<{ room: Room; onBack: () => void }>) {
  const t = useT();
  const invite = useRoomInvite({ room, listed: true, onSent: onBack });
  return (
    <>
      <RoomPanelSubHeader title={t('together.people')} onBack={onBack} />
      <ScrollArea flex>
        <Box p={16}>
          <PeopleList
            people={invite.people}
            invite={invite.picks}
            onInvite={invite.setPicks}
            watching={room.members.length}
          />
        </Box>
      </ScrollArea>
      <Box p={16} gap={8}>
        <PeopleStatus
          people={invite.people.data}
          invite={invite.picks}
          watching={room.members.length}
          failure={invite.failure}
        />
        <InviteButton invite={invite} />
        <ShareRoomButton roomId={room.id} />
      </Box>
    </>
  );
}

function InviteButton({ invite }: Readonly<{ invite: ReturnType<typeof useRoomInvite> }>) {
  const t = useT();
  return (
    <Button
      variant="primary"
      icon="user-plus"
      label={t('together.invite')}
      loading={invite.busy}
      disabled={invite.picks.length === 0}
      onPress={invite.send}
    />
  );
}
