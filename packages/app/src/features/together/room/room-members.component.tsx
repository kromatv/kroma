import type { RoomMember } from '@kromatv/client/together';
import { useT } from '@kromatv/ui';
import { ListRow } from '@kromatv/ui/kit';
import { MEMBER_LOOK, RoomFace } from '#app/features/together/room/room-face.component';

const FACE = 36;

/** Everyone in a room, each ringed and saying what their player is doing. */
export function RoomMembers({ members }: Readonly<{ members: readonly RoomMember[] }>) {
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
  return (
    <ListRow.Root>
      <ListRow.Leading>
        <RoomFace member={member} size={FACE} />
      </ListRow.Leading>
      <ListRow.Label>{member.name}</ListRow.Label>
      <ListRow.Hint>{t(MEMBER_LOOK[member.state].said)}</ListRow.Hint>
    </ListRow.Root>
  );
}
