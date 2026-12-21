import type { UserId } from '@kromatv/client/accounts';
import type { Room, Watcher } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { Box, backdropBlur, styles, useKeyboardInset, useStyles } from '@kromatv/ui/kit';
import { type ComponentType, type ReactNode, useEffect, useState } from 'react';
import { RoomChatView } from '#app/features/together/room/room-chat-view.component';
import { RoomInviteView } from '#app/features/together/room/room-invite-view.component';
import { useRoomPanel } from '#app/features/together/room/room-panel-state';
import { RoomPeopleView } from '#app/features/together/room/room-people-view.component';
import { RoomStartView } from '#app/features/together/room/room-start-view.component';
import { useRoomChat } from '#app/features/together/room/use-room-chat.hook';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

/** What a room's panel shows: who is in the room of `session`, what happened
 *  in it, and `title`, what they watch; `kids` for a Kids profile. */
export interface RoomPanelProps {
  session: RoomSession | null;
  viewer: UserId | null;
  kids: boolean;
  title: string;
}

type PanelView = 'chat' | 'people' | 'invite';

interface Seat {
  room: Room;
  me: Watcher;
}

interface ViewProps {
  session: RoomSession;
  room: Room;
  me: Watcher;
  kids: boolean;
  title: string;
  go: (view: PanelView) => void;
}

function Chat({ go, ...shown }: Readonly<ViewProps>) {
  return <RoomChatView {...shown} onPeople={() => go('people')} onInvite={() => go('invite')} />;
}

function People({ session, room, title, go }: Readonly<ViewProps>) {
  return (
    <RoomPeopleView
      session={session}
      room={room}
      title={title}
      onBack={() => go('chat')}
      onInvite={() => go('invite')}
    />
  );
}

function Invite({ room, go }: Readonly<ViewProps>) {
  return <RoomInviteView room={room} onBack={() => go('people')} />;
}

const VIEWS: Readonly<Record<PanelView, ComponentType<ViewProps>>> = {
  chat: Chat,
  people: People,
  invite: Invite,
};

const sDefinition = styles({
  frame: {
    flex: 1,
    minH: 0,
    bg: 'playerSurface/90',
    border: 'border',
    borderWidth: 0,
    borderStartWidth: 1,
  },
  frost: backdropBlur(12),
});

/** One panel for a room, docked beside or under the picture and never over it:
 *  who is here, the conversation with the room's history and its reactions,
 *  and the composer, but to a Kids profile, which sees the people and the
 *  reactions alone. Seeing it reads every message. Without a room, once it is
 *  over, and once the person left it, the people to start one with where the
 *  player offers it, else nothing. */
export function RoomPanel({ session, viewer, kids, title }: Readonly<RoomPanelProps>) {
  const seat = seatOf(useLiveRoom(session), viewer);
  const { offer } = useRoomPanel();
  if (session && seat) {
    return <Panel session={session} room={seat.room} me={seat.me} kids={kids} title={title} />;
  }
  return offer ? (
    <PanelFrame>
      <RoomStartView offer={offer} title={title} />
    </PanelFrame>
  ) : null;
}

function seatOf(room: Room | null, viewer: UserId | null): Seat | null {
  const me = room?.members.find((member) => member.userId === viewer);
  return room && me ? { room, me } : null;
}

function useReadWhileShown(session: RoomSession): void {
  const { unread } = useRoomChat(session);
  useEffect(() => {
    if (unread !== 0) {
      session.chat.read();
    }
  }, [session, unread]);
}

function PanelFrame({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={[s.frame, s.frost]} pb={useKeyboardInset()}>
      {children}
    </Box>
  );
}

function Panel(shown: Readonly<Omit<ViewProps, 'go'>>) {
  const [view, setView] = useState<PanelView>('chat');
  const View = VIEWS[view];
  useReadWhileShown(shown.session);
  return (
    <PanelFrame>
      <View {...shown} go={setView} />
    </PanelFrame>
  );
}
