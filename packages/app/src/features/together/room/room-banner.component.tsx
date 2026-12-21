import type { UserId } from '@kromatv/client/accounts';
import type { Watcher } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { formatTimecodeMs } from '@kromatv/ui/intl';
import { Box, backdropBlur, Text, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useBriefly } from '#app/features/together/room/use-briefly.hook';
import { fromOthers, useRoomChat } from '#app/features/together/room/use-room-chat.hook';
import {
  type RoomBannerShown,
  useRoomBanner,
} from '#app/features/together/room/use-room-banner.hook';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';

const AVATAR_SIZE = 24;
const BELOW_TOP_BAR = 96;
const MESSAGE_SHOWN_MS = 5000;
const MESSAGE_WIDTH = 560;

const sDefinition = styles({
  lane: {
    position: 'absolute',
    start: 0,
    end: 0,
    z: 30,
    align: 'center',
    gap: 8,
    pointerEvents: 'none',
  },
  frost: backdropBlur(12),
  said: { shrink: 1, maxW: MESSAGE_WIDTH },
});

interface RoomBannerProps {
  session: RoomSession | null;
  viewer: UserId | null;
  kids: boolean;
}

interface RoomBannerPlace extends RoomBannerProps {
  top?: number;
}

/** The banners a player in a room shows at the top of the picture, `top`
 *  points down, clear of the subtitles, whether the controls show or not. One
 *  when someone other than `viewer` plays, pauses, seeks, joins, leaves, stalls
 *  or is left to catch up, for about three seconds, and under it the last
 *  message someone else wrote, for five, but to a Kids profile. Nothing without
 *  a room. */
export function RoomBanner({
  session,
  viewer,
  kids,
  top = BELOW_TOP_BAR,
}: Readonly<RoomBannerPlace>) {
  const s = useStyles(sDefinition);
  const shown = useRoomBanner(session, viewer);
  if (!session) {
    return null;
  }
  return (
    <Box style={[s.lane, { top }]} accessibilityLiveRegion="polite">
      {shown ? <Banner shown={shown} /> : null}
      <MessageBanner session={session} viewer={viewer} kids={kids} />
    </Box>
  );
}

function Banner({ shown: { said, by, positionMs } }: Readonly<{ shown: RoomBannerShown }>) {
  const t = useT();
  return (
    <Pill by={by}>
      <Text variant="body" color="white">
        {t(said, { name: by.name, time: formatTimecodeMs(positionMs) })}
      </Text>
    </Pill>
  );
}

function MessageBanner({ session, viewer, kids }: Readonly<RoomBannerProps>) {
  const s = useStyles(sDefinition);
  const { messages } = useRoomChat(session);
  const shown = useBriefly(fromOthers(messages.at(-1), viewer), MESSAGE_SHOWN_MS);
  if (kids || !shown) {
    return null;
  }
  return (
    <Pill by={shown.by}>
      <Box style={s.said}>
        <Text variant="label" color="white">
          {shown.by.name}
        </Text>
        <Text variant="body" color="white" lines={2}>
          {shown.text}
        </Text>
      </Box>
    </Pill>
  );
}

function Pill({ by, children }: Readonly<{ by: Watcher; children: ReactNode }>) {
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
      <WatcherAvatar watcher={by} size={AVATAR_SIZE} />
      {children}
    </Box>
  );
}
