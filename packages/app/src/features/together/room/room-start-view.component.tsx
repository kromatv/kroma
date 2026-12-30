import { useT } from '@kromatv/ui';
import { Box, Button, ScrollArea } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { PeopleList } from '#app/features/together/people-list.component';
import { PeopleStatus } from '#app/features/together/people-status.component';
import { RoomPanelSubHeader } from '#app/features/together/room/room-panel-header.component';
import type { RoomStartOffer } from '#app/features/together/room/room-panel-state';
import { useRoomStart } from '#app/features/together/use-room-start.hook';
import { useSignedInClient } from '#app/shared/platform/app-platform';

/** A player's panel outside a room: the people who may watch `title` with the
 *  viewer, and Start, which starts a room on the `offer` from the player's
 *  moment and takes the player into it (PLAY-87, PLAY-88). */
export function RoomStartView({
  offer,
  title,
}: Readonly<{ offer: RoomStartOffer; title: string }>) {
  const t = useT();
  const client = useSignedInClient();
  const people = useQuery(client.query.together.people(offer.item.id));
  const picked = useRoomStart(offer.item, offer);
  return (
    <>
      <RoomPanelSubHeader title={t('together.watch')} hint={title} />
      <ScrollArea flex>
        <Box p={16}>
          <PeopleList people={people} invite={picked.invite} onInvite={picked.setInvite} />
        </Box>
      </ScrollArea>
      <Box gap={8} p={16}>
        <PeopleStatus people={people.data} invite={picked.invite} failure={picked.failure} />
        <Button
          variant="primary"
          icon="users-group"
          label={t('together.start')}
          loading={picked.busy}
          onPress={picked.start}
        />
      </Box>
    </>
  );
}
