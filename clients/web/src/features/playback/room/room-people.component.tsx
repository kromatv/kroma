import type { Room } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { AvatarGroup, Focusable, sv, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { RoomSheet } from '#web/features/playback/room/room-sheet.component';
import { useLiveRoom } from '#web/features/playback/use-live-room.hook';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';

const FACES = 3;
const FACE_SIZE = 24;

const pill = sv({
  base: {
    row: true,
    align: 'center',
    gap: 8,
    ps: 4,
    pe: 12,
    py: 4,
    radius: 'pill',
    bg: 'tint/10',
    border: 'borderStrong',
    _hover: { bg: 'tint/18' },
    _press: { bg: 'tint/26' },
  },
});

/** The people pill of a player in a room: up to three faces and how many
 *  watch, opening the sheet that lists them. Nothing without a room, once it
 *  is over, and once the person left it. */
export function RoomPeople({
  session,
  title,
}: Readonly<{ session: RoomSession | null; title: string }>) {
  const t = useT();
  const room = useLiveRoom(session);
  const [open, setOpen] = useState(false);
  if (!session || !room) {
    return null;
  }
  const count = room.members.length;
  return (
    <>
      <Focusable sv={pill} label={t('together.watching', { count })} onPress={() => setOpen(true)}>
        <Faces room={room} />
        <Text variant="meta" color="white">
          {String(count)}
        </Text>
      </Focusable>
      {open ? (
        <RoomSheet session={session} room={room} title={title} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function Faces({ room }: Readonly<{ room: Room }>) {
  return (
    <AvatarGroup.Root label={room.members.map(({ name }) => name).join(', ')} size={FACE_SIZE}>
      {room.members.slice(0, FACES).map((member) => (
        <UserAvatar
          key={member.userId}
          name={member.name}
          avatarUrl={member.avatarUrl}
          seed={member.userId}
          size={FACE_SIZE}
        />
      ))}
    </AvatarGroup.Root>
  );
}
