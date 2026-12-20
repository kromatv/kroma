import type { MemberState, Room, RoomMember } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Button, Dialog, ListRow, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useRoomInvite } from '#web/features/playback/room/use-room-invite.hook';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';
import { PeopleList } from '#web/shared/ui/together/people-list.component';

const AVATAR_SIZE = 32;

const HELD_UP: Partial<Record<MemberState, MessageKey>> = {
  loading: 'together.waitingForThem',
  stalled: 'together.waitingForThem',
  away: 'together.away',
};

type Invite = ReturnType<typeof useRoomInvite>;

interface RoomSheetProps {
  session: RoomSession;
  room: Room;
  title: string;
  onClose: () => void;
}

/** The sheet the people pill opens on `room`: who watches, each with what
 *  holds them up when something does, then Invite and Leave. Invite turns it
 *  into the list of the people who may still join, and sends them their
 *  invitation. */
export function RoomSheet({ session, room, title, onClose }: Readonly<RoomSheetProps>) {
  const t = useT();
  const [inviting, setInviting] = useState(false);
  const invite = useRoomInvite({ room, listed: inviting, onSent: () => setInviting(false) });
  return (
    <Dialog.Root open onClose={onClose} title={t('together.watch')} description={title} width="sm">
      <Dialog.Panel>
        {inviting ? (
          <InviteList invite={invite} watching={room.members.length} />
        ) : (
          <Members members={room.members} />
        )}
      </Dialog.Panel>
      <Dialog.Footer>
        {inviting ? (
          <InviteActions invite={invite} onBack={() => setInviting(false)} />
        ) : (
          <RoomActions onInvite={() => setInviting(true)} onLeave={() => void session.leave()} />
        )}
      </Dialog.Footer>
    </Dialog.Root>
  );
}

function Members({ members }: Readonly<{ members: readonly RoomMember[] }>) {
  return (
    <ListRow.Group size="sm">
      {members.map((member) => (
        <Member key={member.userId} member={member} />
      ))}
    </ListRow.Group>
  );
}

function Member({ member }: Readonly<{ member: RoomMember }>) {
  const t = useT();
  const heldUp = HELD_UP[member.state];
  return (
    <ListRow.Root>
      <ListRow.Leading>
        <UserAvatar
          name={member.name}
          avatarUrl={member.avatarUrl}
          seed={member.userId}
          size={AVATAR_SIZE}
        />
      </ListRow.Leading>
      <ListRow.Label>{member.name}</ListRow.Label>
      {heldUp ? <ListRow.Hint>{t(heldUp)}</ListRow.Hint> : null}
    </ListRow.Root>
  );
}

function RoomActions({
  onInvite,
  onLeave,
}: Readonly<{ onInvite: () => void; onLeave: () => void }>) {
  const t = useT();
  return (
    <Dialog.Actions onConfirm={onInvite} confirmLabel={t('together.invite')}>
      <Button variant="ghost" size="sm" label={t('together.leave')} onPress={onLeave} />
    </Dialog.Actions>
  );
}

function InviteList({ invite, watching }: Readonly<{ invite: Invite; watching: number }>) {
  const t = useT();
  return (
    <>
      <PeopleList
        people={invite.people}
        invite={invite.picks}
        onInvite={invite.setPicks}
        watching={watching}
      />
      {invite.failed ? (
        <Text variant="meta" color="danger">
          {t('together.inviteFailed')}
        </Text>
      ) : null}
    </>
  );
}

function InviteActions({ invite, onBack }: Readonly<{ invite: Invite; onBack: () => void }>) {
  const t = useT();
  return (
    <Dialog.Actions
      onCancel={onBack}
      cancelLabel={t('common.back')}
      onConfirm={invite.send}
      confirmLabel={t('together.invite')}
      busy={invite.busy}
      disabled={invite.picks.length === 0}
    />
  );
}
