import type { MediaItem } from '@kromatv/client/media';
import { z } from 'zod';
import type { Casting } from './casting';

/** What a load leaves on the TV as its `customData`: the title, the second of it
 *  the TV's clock counts from, and how it was sent. Any sender that joins the
 *  session reads it there. */
export const GoogleCastNote = z.object({
  itemId: z.string().nonempty(),
  originSec: z.number(),
  audioIndex: z.number(),
  subtitleIndex: z.number().optional(),
  rung: z.number(),
});
export type GoogleCastNote = z.infer<typeof GoogleCastNote>;

const Named = GoogleCastNote.pick({ itemId: true })
  .transform(({ itemId }) => itemId)
  .nullable()
  .catch(null);
const Left = GoogleCastNote.nullable().catch(null);

/** The title a TV's `customData` names, and the whole note. A sender from before
 *  notes named the title alone. */
export function readNote(customData: unknown): {
  itemId: string | null;
  note: GoogleCastNote | null;
} {
  return { itemId: Named.parse(customData), note: Left.parse(customData) };
}

/** The note a load of `casting` leaves. */
export function noteOf({ item, choice, originSec, rung }: Casting): GoogleCastNote {
  const { audioIndex, subtitleIndex } = choice;
  const note = { itemId: item.id, originSec, audioIndex, rung };
  return subtitleIndex === null ? note : { ...note, subtitleIndex };
}

/** The title a note was left for, as its sender held it. It has played already. */
export function castingOfNote(item: MediaItem, note: GoogleCastNote, now: number): Casting {
  const { audioIndex, subtitleIndex = null, originSec, rung } = note;
  return {
    item,
    choice: { audioIndex, subtitleIndex },
    rendition: subtitleIndex,
    textPending: false,
    rung,
    originSec,
    playedAt: now,
    pausedAt: null,
  };
}
