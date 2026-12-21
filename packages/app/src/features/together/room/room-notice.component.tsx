import type { UserId } from '@kromatv/client/accounts';
import type { RoomEntry, RoomMessage, RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Focusable, styles, Text, useStyles } from '@kromatv/ui/kit';
import { RoomGlass } from '#app/features/together/room/room-glass.component';
import { useRoomPanel } from '#app/features/together/room/room-panel-state';
import { useBriefly } from '#app/features/together/room/use-briefly.hook';
import { fromOthers, useRoomChat } from '#app/features/together/room/use-room-chat.hook';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';

const SHOWN_MS = 5000;
const WIDTH = 344;
const AVATAR_SIZE = 36;

const sDefinition = styles({ start: { self: 'flex-start', maxW: '100%' } });

function lastMessage(entries: readonly RoomEntry[]): RoomMessage | undefined {
  return [...entries].reverse().find((entry): entry is RoomMessage => entry.kind === 'message');
}

interface RoomNoticeProps {
  session: RoomSession;
  viewer: UserId | null;
  kids: boolean;
}

/** The last message someone other than `viewer` wrote, as a notification for
 *  five seconds that opens the room's panel; none while the panel shows the
 *  conversation, and none to a Kids profile. */
export function RoomNotice({ session, viewer, kids }: Readonly<RoomNoticeProps>) {
  const panel = useRoomPanel();
  const { entries } = useRoomChat(session);
  const shown = useBriefly(fromOthers(lastMessage(entries), viewer), SHOWN_MS);
  if (kids || panel.open || !shown) {
    return null;
  }
  return <Notice message={shown} onOpen={panel.show} />;
}

function Notice({ message, onOpen }: Readonly<{ message: RoomMessage; onOpen: () => void }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  return (
    <Focusable
      style={s.start}
      label={t('together.panel.notice', { name: message.by.name })}
      onPress={onOpen}
    >
      <RoomGlass row gap={12} w={WIDTH} maxW="100%" ps={12} pe={16} pt={12} pb={14} radius="row">
        <WatcherAvatar watcher={message.by} size={AVATAR_SIZE} circle />
        <Box flex gap={2}>
          <Text variant="label" color="white">
            {message.by.name}
          </Text>
          <Text variant="meta" color="white/90" lines={2}>
            {message.text}
          </Text>
        </Box>
      </RoomGlass>
    </Focusable>
  );
}
