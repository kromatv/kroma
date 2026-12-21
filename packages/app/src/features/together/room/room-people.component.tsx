import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Focusable, sv, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { RoomSheet } from '#app/features/together/room/room-sheet.component';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';
import { RoomFaces } from '#app/features/together/room-faces.component';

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
        <RoomFaces people={room.members} size={FACE_SIZE} />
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
