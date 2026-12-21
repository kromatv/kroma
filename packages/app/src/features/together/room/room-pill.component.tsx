import type { Room, Watcher } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  backdropBlur,
  type ColorValue,
  Focusable,
  Icon,
  styles,
  sv,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useSpeaking } from '#app/features/together/room/room-call-context.component';
import { useRoomPanel } from '#app/features/together/room/room-panel-state';
import { useRoomChat } from '#app/features/together/room/use-room-chat.hook';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';
import { type RoomFaceProps, RoomFaces } from '#app/features/together/room-faces.component';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';

const FACE_SIZE = 28;
const GLYPH = 20;
const DOT = 9;
const HEARD_RING = 2;

const pill = sv({
  base: {
    row: true,
    align: 'center',
    gap: 8,
    h: 44,
    ps: 5,
    pe: 14,
    radius: 'pill',
    bg: 'black/46',
    border: 'tint/12',
    _hover: { bg: 'black/60' },
    _press: { bg: 'black/70' },
  },
  variants: {
    open: {
      true: {
        bg: 'white/95',
        border: 'white/70',
        _hover: { bg: 'white' },
        _press: { bg: 'white' },
      },
    },
  },
  defaults: { open: false },
});

const sDefinition = styles({
  frost: backdropBlur(12),
  heard: { borderWidth: HEARD_RING },
  rule: { w: 1, h: 18, opacity: 0.22 },
  dot: {
    position: 'absolute',
    top: -2,
    end: -3,
    w: DOT,
    h: DOT,
    radius: 'circle',
    bg: 'accent',
  },
});

interface RoomPillProps {
  session: RoomSession | null;
  kids: boolean;
}

/** The room pill of a player in a room: up to three faces, how many watch and,
 *  but to a Kids profile, the chat glyph with a dot once someone else wrote
 *  since the person last read. It opens the room panel and closes it again.
 *  Nothing without a room, once it is over, and once the person left it. */
export function RoomPill({ session, kids }: Readonly<RoomPillProps>) {
  const room = useLiveRoom(session);
  return room ? <Pill session={session} room={room} kids={kids} /> : null;
}

function Pill({ session, room, kids }: Readonly<RoomPillProps & { room: Room }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const panel = useRoomPanel();
  const unread = useRoomChat(session).unread > 0;
  const count = room.members.length;
  const ink: ColorValue = panel.open ? 'accentInk' : 'white';
  const ring: ColorValue = panel.open ? 'white' : 'black/46';
  return (
    <Focusable
      sv={pill}
      vars={{ open: panel.open }}
      style={s.frost}
      label={t(unread ? 'together.unread' : 'together.watching', { count })}
      expanded={panel.open}
      onPress={panel.toggle}
    >
      <RoomFaces people={room.members} size={FACE_SIZE} ring={ring} face={HeardFace} />
      <Text variant="label" color={ink}>
        {String(count)}
      </Text>
      {kids ? null : <ChatGlyph ink={ink} unread={unread} />}
    </Focusable>
  );
}

function HeardFace({ person, size }: Readonly<RoomFaceProps<Watcher>>) {
  const s = useStyles(sDefinition);
  const heard = useSpeaking(person.userId);
  return (
    <Box>
      <WatcherAvatar watcher={person} size={size} />
      {heard ? <Box fill radius="circle" border="text" style={s.heard} /> : null}
    </Box>
  );
}

function ChatGlyph({ ink, unread }: Readonly<{ ink: ColorValue; unread: boolean }>) {
  const s = useStyles(sDefinition);
  return (
    <>
      <Box bg={ink} style={s.rule} />
      <Box>
        <Icon name="message-circle" size={GLYPH} color={ink} />
        {unread ? <Box style={s.dot} /> : null}
      </Box>
    </>
  );
}
