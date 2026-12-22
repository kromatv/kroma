import type { CallPicture } from '@kromatv/core';
import type { RoomMember } from '@kromatv/client/together';
import { useSpeaking } from '@kromatv/core/react';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const RING = 3;

const sDefinition = styles({
  tile: { overflow: 'hidden', bg: 'black', borderWidth: RING },
  picture: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 },
});

interface FaceTileProps {
  member: RoomMember;
  picture: CallPicture | undefined;
  size: number;
  mine: boolean;
}

/** The face of someone whose camera is on, in a disc `size` px across, ringed
 *  bright while they are heard (PLAY-145): their avatar until the picture
 *  comes, and `mine` the way a mirror shows it. */
export function FaceTile({ member, picture, size, mine }: Readonly<FaceTileProps>) {
  const s = useStyles(sDefinition);
  const { FacePicture } = useAppPlatform();
  const heard = useSpeaking(member.userId);
  return (
    <Box
      w={size}
      h={size}
      center
      radius="circle"
      border={heard ? 'white' : 'tint/20'}
      style={s.tile}
      role="img"
      accessibilityLabel={member.name}
    >
      <WatcherAvatar watcher={member} size={size} circle />
      {picture && FacePicture ? (
        <Box style={s.picture}>
          <FacePicture picture={picture} mirrored={mine} />
        </Box>
      ) : null}
    </Box>
  );
}
