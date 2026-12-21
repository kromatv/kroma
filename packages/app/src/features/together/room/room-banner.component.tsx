import type { UserId } from '@kromatv/client/accounts';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { formatTimecodeMs } from '@kromatv/ui/intl';
import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import { RoomGlass } from '#app/features/together/room/room-glass.component';
import { RoomNotice } from '#app/features/together/room/room-notice.component';
import {
  type RoomBannerShown,
  useRoomBanner,
} from '#app/features/together/room/use-room-banner.hook';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';

const AVATAR_SIZE = 28;
const BELOW_TOP_BAR = 96;

const sDefinition = styles({
  lane: {
    position: 'absolute',
    start: 0,
    end: 0,
    z: 30,
    px: 24,
    gap: 8,
    pointerEvents: 'box-none',
  },
});

interface RoomBannerProps {
  session: RoomSession | null;
  viewer: UserId | null;
  kids: boolean;
  top?: number;
}

/** What a player in a room says at the top of the picture, `top` points down,
 *  clear of the subtitles, whether the controls show or not: a capsule in the
 *  middle when someone other than `viewer` plays, pauses, seeks, joins, leaves,
 *  stalls or is left to catch up, for about three seconds, and under it at the
 *  start the last message someone else wrote, for five, but to a Kids profile.
 *  Nothing without a room. */
export function RoomBanner({
  session,
  viewer,
  kids,
  top = BELOW_TOP_BAR,
}: Readonly<RoomBannerProps>) {
  const s = useStyles(sDefinition);
  const shown = useRoomBanner(session, viewer);
  if (!session) {
    return null;
  }
  return (
    <Box style={[s.lane, { top }]} accessibilityLiveRegion="polite">
      {shown ? <Capsule shown={shown} /> : null}
      <RoomNotice session={session} viewer={viewer} kids={kids} />
    </Box>
  );
}

function Capsule({ shown: { said, by, positionMs } }: Readonly<{ shown: RoomBannerShown }>) {
  const t = useT();
  return (
    <RoomGlass self="center" row align="center" gap={10} h={40} ps={6} pe={16} radius="pill">
      <WatcherAvatar watcher={by} size={AVATAR_SIZE} circle />
      <Text variant="label" color="white">
        {t(said, { name: by.name, time: formatTimecodeMs(positionMs) })}
      </Text>
    </RoomGlass>
  );
}
