import type { UserId } from '@kromatv/client/accounts';
import type { RoomPresence } from '@kromatv/core';
import { useCallNow, useLiveRoom } from '@kromatv/core/react';
import { FaceTile } from '@kromatv/room-call';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';
import { useAppPlatform } from '#app/shared/platform/app-platform';

interface OwnFaceProps {
  session: RoomPresence | null;
  viewer: UserId | null;
  size: number;
}

/** The viewer's own face while their camera is on, in a disc `size` across,
 *  for a device that leaves the others' to the screen beside it (PLAY-166).
 *  Nothing while the camera is off, and nothing on a shell that draws no
 *  faces. */
export function OwnFace({ session, viewer, size }: Readonly<OwnFaceProps>) {
  const { FacePicture } = useAppPlatform();
  const { camera, faces } = useCallNow().state;
  const me = useLiveRoom(session)?.members.find(({ userId }) => userId === viewer);
  if (!me || !FacePicture || camera !== 'on') {
    return null;
  }
  return (
    <FaceTile person={me} size={size} picture={faces.get(me.userId)} mirrored Face={FacePicture}>
      <WatcherAvatar watcher={me} size={size} circle />
    </FaceTile>
  );
}
