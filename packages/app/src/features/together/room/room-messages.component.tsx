import type { UserId } from '@kromatv/client/accounts';
import type { Watcher } from '@kromatv/client/together';
import type { RoomMessage, RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, IconButton, styles, useStyles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { RoomMessagesSheet } from '#app/features/together/room/room-messages-sheet.component';
import { useRoomChat } from '#app/features/together/room/use-room-chat.hook';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

const DIAMETER = 32;
const DOT = 8;

const sDefinition = styles({
  dot: { position: 'absolute', top: 0, end: 0, w: DOT, h: DOT, radius: 'circle', bg: 'accent' },
});

interface RoomMessagesProps {
  session: RoomSession | null;
  viewer: UserId | null;
  kids: boolean;
}

/** The messages button of a player in a room, with a dot once someone else
 *  wrote since the person last opened them, and the sheet it opens. Nothing
 *  for a Kids profile, without a room, once it is over, and once the person
 *  left it. */
export function RoomMessages({ session, viewer, kids }: Readonly<RoomMessagesProps>) {
  const room = useLiveRoom(session);
  const me = room?.members.find((member) => member.userId === viewer);
  if (kids || !session || !me) {
    return null;
  }
  return <Messages session={session} me={me} />;
}

function unread(messages: readonly RoomMessage[], seen: number, me: Watcher): boolean {
  return messages.slice(seen).some(({ by }) => by.userId !== me.userId);
}

function useOpened(messages: readonly RoomMessage[], me: Watcher) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  return {
    open,
    dot: !open && unread(messages, seen, me),
    show: () => setOpen(true),
    hide: () => {
      setSeen(messages.length);
      setOpen(false);
    },
  };
}

function Messages({ session, me }: Readonly<{ session: RoomSession; me: Watcher }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const { messages } = useRoomChat(session);
  const opened = useOpened(messages, me);
  return (
    <>
      <Box>
        <IconButton
          icon="message-circle"
          diameter={DIAMETER}
          label={t(opened.dot ? 'together.unread' : 'together.messages')}
          onPress={opened.show}
        />
        {opened.dot ? <Box style={s.dot} /> : null}
      </Box>
      {opened.open ? (
        <RoomMessagesSheet session={session} me={me} messages={messages} onClose={opened.hide} />
      ) : null}
    </>
  );
}
