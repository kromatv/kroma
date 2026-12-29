import type { Library } from '@kromatv/client/media';
import { type Shelf, type Shelved, shelvesOf } from '@kromatv/core';
import type { MovieCardView, ShowCardView } from '#web/shared/lib/connection/api';
import { oncePerList } from '#web/shared/lib/once-per-list';

/** A catalogue by the libraries it comes from, as `shelvesOf` files it. */
export type ShelvesIn<T> = (titles: readonly T[]) => (libraries: readonly Library[]) => Shelf<T>[];

/** The shelves of one kind of title, filed once for a catalogue and the
 * libraries of the server, so that what is worked out of a shelf is too. */
export function browseShelves<T extends Shelved>(): ShelvesIn<T> {
  return oncePerList((titles: readonly T[]) =>
    oncePerList((libraries: readonly Library[]) => shelvesOf(titles, libraries)),
  );
}

export const filmShelves = browseShelves<MovieCardView>();

export const showShelves = browseShelves<ShowCardView>();
