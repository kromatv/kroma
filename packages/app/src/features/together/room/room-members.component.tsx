import type { RoomMember } from '@kromatv/client/together';
import { useT } from '@kromatv/ui';
import { Icon, ListRow } from '@kromatv/ui/kit';
import { useSpeaking } from '#app/features/together/room/room-call-context.component';
import { MEMBER_LOOK, RoomFace } from '#app/features/together/room/room-face.component';

const FACE = 36;
const MIC = 18;

/** Everyone in a room, each ringed and saying what their player is doing, or
 *  that they are heard in the room's call right now, with a microphone beside
 *  whoever has theirs on. */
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
  const heard = useSpeaking(member.userId);
  return (
    <ListRow.Root>
      <ListRow.Leading>
        <RoomFace member={member} size={FACE} />
      </ListRow.Leading>
      <ListRow.Label>{member.name}</ListRow.Label>
      <ListRow.Hint>{t(heard ? 'together.talking' : MEMBER_LOOK[member.state].said)}</ListRow.Hint>
      {member.call?.mic ? (
        <ListRow.Trailing>
          <Icon name="microphone" size={MIC} color={heard ? 'text' : 'glyphDim'} />
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}
