import type { KromaClient } from '@kromatv/client';
import { ItemId } from '@kromatv/client/media';
import type { GoogleCastMediaStatus } from './bridge';
import type { Casting } from './casting';
import { castingOfNote } from './note';
import { fetchItem } from './opening';

/** What finding a lost title takes. `mine` names the title this device had put
 *  on a TV when it was last closed. */
export interface LostTitleOptions {
  client: KromaClient;
  mine: () => string | null;
  now: () => number;
}

/** Finds the title this device had put on a TV before it was closed, by the note
 *  its load left there. It looks until the device casts again. */
export class LostTitle {
  private readonly options: LostTitleOptions;
  private looking = true;

  constructor(options: LostTitleOptions) {
    this.options = options;
  }

  forget(): void {
    this.looking = false;
  }

  async find(media: GoogleCastMediaStatus | null): Promise<Casting | null> {
    const note = media?.state === 'idle' ? null : media?.note;
    if (!this.looking || !note || note.itemId !== this.options.mine()) {
      return null;
    }
    this.looking = false;
    const item = await fetchItem(this.options.client, ItemId.parse(note.itemId));
    if (typeof item === 'string') {
      this.looking = item === 'cast.failed';
      return null;
    }
    return castingOfNote(item, note, this.options.now());
  }
}
