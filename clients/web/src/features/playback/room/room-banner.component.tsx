import type { UserId } from '@kromatv/client/accounts';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { formatTimecodeMs } from '@kromatv/ui/intl';
import { Box, backdropBlur, Text, styles, useStyles } from '@kromatv/ui/kit';
import {
  type RoomBannerShown,
  useRoomBanner,
} from '#web/features/playback/room/use-room-banner.hook';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';

const AVATAR_SIZE = 24;
const BELOW_TOP_BAR = 96;

const sDefinition = styles({
  lane: {
    position: 'absolute',
    top: BELOW_TOP_BAR,
    start: 0,
    end: 0,
    z: 30,
    align: 'center',
    pointerEvents: 'none',
  },
  frost: backdropBlur(12),
});

/** The banner a player in a room shows at the top of the picture, clear of the
 *  subtitles, when someone other than `viewer` plays, pauses, seeks, joins,
 *  leaves, stalls or is left to catch up. One at a time, for about three
 *  seconds, whether the controls show or not. Nothing without a room. */
export function RoomBanner({
  session,
  viewer,
}: Readonly<{ session: RoomSession | null; viewer: UserId | null }>) {
  const s = useStyles(sDefinition);
  const shown = useRoomBanner(session, viewer);
  if (!session) {
    return null;
  }
  return (
    <Box style={s.lane} accessibilityLiveRegion="polite">
      {shown ? <Banner shown={shown} /> : null}
    </Box>
  );
}

function Banner({ shown: { said, by, positionMs } }: Readonly<{ shown: RoomBannerShown }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  return (
    <Box
      row
      align="center"
      gap={10}
      ps={6}
      pe={16}
      py={6}
      radius="pill"
      bg="black/60"
      style={s.frost}
    >
      <UserAvatar name={by.name} avatarUrl={by.avatarUrl} seed={by.userId} size={AVATAR_SIZE} />
      <Text variant="body" color="white">
        {t(said, { name: by.name, time: formatTimecodeMs(positionMs) })}
      </Text>
    </Box>
  );
}
