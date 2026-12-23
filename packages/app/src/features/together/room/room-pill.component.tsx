import type { Room, Watcher } from '@kromatv/client/together';
import type { RoomPresence } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  type ColorValue,
  Focusable,
  Icon,
  styles,
  sv,
  Text,
  useBreakpoint,
  useFrostCoat,
  useStyles,
  useSv,
} from '@kromatv/ui/kit';
import { useLiveRoom, useRoomChat } from '@kromatv/core/react';
import { HeardRing } from '@kromatv/room-call';
import { useRoomPanel } from '#app/features/together/room/room-panel-state';
import { type RoomFaceProps, RoomFaces } from '#app/features/together/room-faces.component';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';

const FACE_SIZE = 28;
const GLYPH = 20;
const DOT = 9;
const FACES = { narrow: 1, wide: 3 };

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
    narrow: { true: { gap: 4, ps: 4, pe: 8 } },
    open: {
      true: {
        bg: 'white/95',
        border: 'white/70',
        _hover: { bg: 'white' },
        _press: { bg: 'white' },
      },
    },
  },
  defaults: { narrow: false, open: false },
});

const sDefinition = styles({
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
  session: RoomPresence | null;
  kids: boolean;
}

/** The room pill of a player in a room: up to three faces, one on a phone held
 *  upright so the player's other buttons keep their room, how many watch and,
 *  but to a Kids profile, the chat glyph with a dot once someone else wrote
 *  since the person last read. It opens the room panel and closes it again.
 *  Nothing without a room, once it is over, and once the person left it. */
export function RoomPill({ session, kids }: Readonly<RoomPillProps>) {
  const room = useLiveRoom(session);
  return room ? <Pill session={session} room={room} kids={kids} /> : null;
}

function Pill({ session, room, kids }: Readonly<RoomPillProps & { room: Room }>) {
  const t = useT();
  const narrow = useBreakpoint() === 'base';
  const panel = useRoomPanel();
  const vars = { narrow, open: panel.open };
  const frost = useFrostCoat(useSv(pill)(vars).root);
  const unread = useRoomChat(session).unread > 0;
  return (
    <Focusable
      sv={pill}
      vars={vars}
      style={frost.style}
      label={t(unread ? 'together.unread' : 'together.watching', { count: room.members.length })}
      expanded={panel.open}
      onPress={panel.toggle}
    >
      {({ slots }) => (
        <>
          {frost.layerFor(slots.root)}
          <PillContents people={room.members} chat={{ kids, unread }} {...vars} />
        </>
      )}
    </Focusable>
  );
}

interface PillContentsProps {
  people: readonly Watcher[];
  chat: { kids: boolean; unread: boolean };
  narrow: boolean;
  open: boolean;
}

function PillContents({ people, chat, narrow, open }: Readonly<PillContentsProps>) {
  const ink: ColorValue = open ? 'accentInk' : 'white';
  const ring: ColorValue = open ? 'white' : 'black/46';
  const most = narrow ? FACES.narrow : FACES.wide;
  return (
    <>
      <RoomFaces people={people} size={FACE_SIZE} most={most} ring={ring} face={HeardFace} />
      <Text variant="label" color={ink}>
        {String(people.length)}
      </Text>
      {chat.kids ? null : <ChatGlyph ink={ink} unread={chat.unread} />}
    </>
  );
}

function HeardFace({ person, size }: Readonly<RoomFaceProps<Watcher>>) {
  return (
    <HeardRing userId={person.userId}>
      <WatcherAvatar watcher={person} size={size} />
    </HeardRing>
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
