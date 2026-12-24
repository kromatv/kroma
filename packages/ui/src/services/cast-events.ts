import type { DeviceId } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import type { ServerEvent } from '@kromatv/client/events';
import { type CastSetters, lettingGo } from './use-cast-held.hook';
import { baseOf, heardBase, type Positioned } from './cast-position';

type PositionBeat = Extract<ServerEvent, { type: 'cast.position' }>;

function beaten(row: CastReceiver, { positionMs, bufferedMs, state }: PositionBeat): CastReceiver {
  return row.nowPlaying
    ? { ...row, nowPlaying: { ...row.nowPlaying, positionMs, bufferedMs, state } }
    : row;
}

/** The rows with `row` in place of the one it updates, or added, in the order
 *  the server lists them: by name. */
function upsert(rows: CastReceiver[], row: CastReceiver): CastReceiver[] {
  const known = rows.some((other) => other.id === row.id);
  const next = known ? rows.map((other) => (other.id === row.id ? row : other)) : [...rows, row];
  return [...next].sort((a, b) => a.name.localeCompare(b.name));
}

function hearPosition(set: CastSetters, driving: DeviceId | null, said: Positioned): void {
  if (said.id === driving) {
    const heard = baseOf(said);
    set.base((base) => heardBase(base, heard));
  }
}

/** Folds one server event into what a sender holds. Only `driving`, the
 *  television it drives, moves its playhead. `onGone` hears that one left the
 *  list, which the server may still be able to bring back. */
export function applyCastEvent(
  event: ServerEvent,
  { set, onGone }: { set: CastSetters; onGone: () => void },
  driving: DeviceId | null,
): void {
  if (event.type === 'cast.receiver') {
    set.receivers((rows) => upsert(rows, event.receiver));
    hearPosition(set, driving, event.receiver);
  } else if (event.type === 'cast.position') {
    const { receiverId: id } = event;
    set.receivers((rows) => rows.map((row) => (row.id === id ? beaten(row, event) : row)));
    hearPosition(set, driving, { id, nowPlaying: event });
  } else if (event.type === 'cast.receiver.gone') {
    set.receivers((rows) => rows.filter((row) => row.id !== event.receiverId));
    onGone();
  } else if (event.type === 'cast.kicked') {
    set.activeId(lettingGo(event.receiverId));
    set.error('cast.kicked');
  }
}
