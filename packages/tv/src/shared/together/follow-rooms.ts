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

class RoomsReader {
  private latest = 0;
  private waiting: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly client: KromaClient,
    private readonly onRooms: OnRooms,
  ) {}

  readonly read = (): void => {
    this.forget();
    const asked = this.latest;
    readRooms(this.client).then(
      (rooms) => {
        if (asked === this.latest) {
          this.onRooms(rooms);
        }
      },
      () => undefined,
    );
  };

  readSoon(): void {
    this.waiting ??= setTimeout(this.read, ROOM_WINDOW_MS);
  }

  forget(): void {
    this.latest += 1;
    clearTimeout(this.waiting);
    this.waiting = undefined;
  }
}

/** Tells `onRooms` the rooms the viewer is in or invited to whose title could
 *  be read: as the television's event socket opens, and again soon after an
 *  invitation arrives or a room changes. A server that does not answer leaves
 *  what was told. The returned function stops. */
export function followRooms(client: KromaClient, events: EventTap, onRooms: OnRooms): () => void {
  const reader = new RoomsReader(client, onRooms);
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
