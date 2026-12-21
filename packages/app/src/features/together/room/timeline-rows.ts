import type { UserId } from '@kromatv/client/accounts';
import type { Watcher } from '@kromatv/client/together';
import type { RoomEntry, RoomMessage, RoomMoved } from '@kromatv/core';

const QUIET_MS = 10 * 60_000;

/** A run of messages one person wrote in a row, `mine` when the viewer did. */
export interface MessageRun {
  kind: 'run';
  id: string;
  by: Watcher;
  mine: boolean;
  messages: readonly RoomMessage[];
}

/** One row of a room's conversation: the time after a quiet spell, a run of
 *  messages, or something someone did to the room. */
export type TimelineRow =
  | { kind: 'time'; id: string; atMs: number }
  | MessageRun
  | { kind: 'change'; id: string; entry: RoomMoved };

type Said = RoomMessage | RoomMoved;

const isSaid = (entry: RoomEntry): entry is Said => entry.kind !== 'reaction';

function written(rows: TimelineRow[], message: RoomMessage, viewer: UserId | null): void {
  const last = rows.at(-1);
  if (last?.kind === 'run' && last.by.userId === message.by.userId) {
    rows[rows.length - 1] = { ...last, messages: [...last.messages, message] };
    return;
  }
  const mine = message.by.userId === viewer;
  rows.push({ kind: 'run', id: `m${message.id}`, by: message.by, mine, messages: [message] });
}

function quietBefore(entry: Said, before: Said | undefined): boolean {
  return !before || entry.atMs - before.atMs >= QUIET_MS;
}

/** `entries` as the rows of a conversation, oldest first: the time on top and
 *  again after ten minutes of quiet, and a person's messages in a row grouped
 *  into one run until a change comes between them. Reactions have no row: they
 *  show over the picture. */
export function timelineRows(entries: readonly RoomEntry[], viewer: UserId | null): TimelineRow[] {
  const rows: TimelineRow[] = [];
  const said = entries.filter(isSaid);
  said.forEach((entry, at) => {
    if (quietBefore(entry, said[at - 1])) {
      rows.push({ kind: 'time', id: `t${entry.id}`, atMs: entry.atMs });
    }
    if (entry.kind === 'message') {
      written(rows, entry, viewer);
    } else {
      rows.push({ kind: 'change', id: `c${entry.id}`, entry });
    }
  });
  return rows;
}
