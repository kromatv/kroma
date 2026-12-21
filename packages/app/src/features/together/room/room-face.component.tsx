import type { MemberState, RoomMember } from '@kromatv/client/together';
import type { MessageKey } from '@kromatv/i18n';
import { Box, type ColorToken, styles, useStyles } from '@kromatv/ui/kit';
import { useSpeaking } from '#app/features/together/room/room-call-context.component';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';
import { type RoomFaceProps, RoomFaces } from '#app/features/together/room-faces.component';

const RING = 2;
const AWAY_OPACITY = 0.45;

const sDefinition = styles({ ring: { borderWidth: RING }, away: { opacity: AWAY_OPACITY } });

interface MemberLook {
  ring: ColorToken;
  said: MessageKey;
  dim: boolean;
}

const WATCHING: MemberLook = { ring: 'success', said: 'together.panel.watching', dim: false };
const HELD_UP: MemberLook = { ring: 'accent', said: 'together.waitingForThem', dim: false };

/** How each member reads in a room's panel: the colour of the ring round their
 *  face, what their status says, and whether they are dimmed as away. */
export const MEMBER_LOOK: Readonly<Record<MemberState, MemberLook>> = {
  watching: WATCHING,
  catchingUp: WATCHING,
  loading: HELD_UP,
  stalled: HELD_UP,
  away: { ring: 'glyphDim', said: 'together.away', dim: true },
};

/** The face of someone in a room, `size` px across, ringed in what their
 *  player is doing: green watching, amber loading or waited for, dimmed away,
 *  and bright while they are heard in the room's call (PLAY-145). */
export function RoomFace({ member, size }: Readonly<{ member: RoomMember; size: number }>) {
  const s = useStyles(sDefinition);
  const look = MEMBER_LOOK[member.state];
  const ring = useSpeaking(member.userId) ? 'text' : look.ring;
  return (
    <Box p={RING} radius="circle" border={ring} style={[s.ring, look.dim ? s.away : null]}>
      <WatcherAvatar watcher={member} size={size} circle />
    </Box>
  );
}

function RingedFace({ person, size }: Readonly<RoomFaceProps<RoomMember>>) {
  return <RoomFace member={person} size={size} />;
}

/** The ringed faces of the first three people in a room, overlapping. */
export function RoomFaceStack({
  members,
  size,
}: Readonly<{ members: readonly RoomMember[]; size: number }>) {
  return <RoomFaces people={members} size={size} face={RingedFace} />;
}
