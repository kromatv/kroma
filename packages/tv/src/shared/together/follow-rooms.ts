import type { KromaClient } from '@kromatv/client';
import type { EventTap } from '#tv/shared/events/event-tap';
import { playingIn, type RoomPlaying } from '#tv/shared/together/playing-in';

const ROOM_TRIGGERS: ReadonlySet<string> = new Set(['together.room', 'notification.created']);
const ROOM_WINDOW_MS = 600;

type OnRooms = (rooms: readonly RoomPlaying[]) => void;

async function readRooms(client: KromaClient): Promise<RoomPlaying[]> {
  const rooms = await client.together.rooms();
  const read = await Promise.allSettled(rooms.map((room) => playingIn(client, room)));
  return read.flatMap((room) => (room.status === 'fulfilled' ? [room.value] : []));
}

function roomsReader(client: KromaClient, onRooms: OnRooms) {
  let latest = 0;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const forget = () => {
    latest += 1;
    clearTimeout(waiting);
    waiting = undefined;
  };
  const read = () => {
    forget();
    const asked = latest;
    readRooms(client).then(
      (rooms) => {
        if (asked === latest) {
          onRooms(rooms);
        }
      },
      () => undefined,
    );
  };
  const readSoon = () => {
    waiting ??= setTimeout(read, ROOM_WINDOW_MS);
  };
  return { read, readSoon, forget };
}

/** Tells `onRooms` the rooms the viewer is in or invited to whose title could
 *  be read: as the television's event socket opens, and again soon after an
 *  invitation arrives or a room changes. A server that does not answer leaves
 *  what was told. The returned function stops. */
export function followRooms(client: KromaClient, events: EventTap, onRooms: OnRooms): () => void {
  const reader = roomsReader(client, onRooms);
  const stop = events.listen({
    onOpen: reader.read,
    onEvent: ({ type }) => {
      if (ROOM_TRIGGERS.has(type)) {
        reader.readSoon();
      }
    },
  });
  return () => {
    stop();
    reader.forget();
  };
}
