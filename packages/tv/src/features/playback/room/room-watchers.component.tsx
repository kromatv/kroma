import { useLiveRoom } from '@kromatv/core/react';
import { HeardRing } from '@kromatv/room-call';
import { useT } from '@kromatv/ui';
import { AvatarGroup, Box, Text } from '@kromatv/ui/kit';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import { WatcherFace } from '#tv/shared/together/watcher-face.component';

const FACE_SIZE = 36;
const FACES = 3;

/** Who watches in the player's room, for its top bar: up to three faces and how
 *  many there are, which the remote passes over, each ringed while they talk
 *  (PLAY-154). Nothing outside a room, and once it is over. */
export function RoomWatchers() {
  const t = useT();
  const room = useLiveRoom(usePlayerRoom()?.session ?? null);
  if (!room) {
    return null;
  }
  const { members } = room;
  return (
    <Box row align="center" gap={10} ps={6} pe={16} py={5} radius="pill" bg="black/46">
      <AvatarGroup.Root
        label={t('together.watching', { count: members.length })}
        size={FACE_SIZE}
        ring="black/46"
      >
        {members.slice(0, FACES).map((member) => (
          <HeardRing key={member.userId} userId={member.userId}>
            <WatcherFace watcher={member} size={FACE_SIZE} />
          </HeardRing>
        ))}
      </AvatarGroup.Root>
      <Text variant="labelTv" color="white">
        {String(members.length)}
      </Text>
    </Box>
  );
}
