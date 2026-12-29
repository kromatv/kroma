import type { Library, LibraryId } from '@kromatv/client/media';

/** What a title's card says of the library it is in. */
export interface Shelved {
  library: LibraryId;
}

/** One library of a page of titles, and those of the titles it holds. */
export interface Shelf<T = unknown> extends Pick<Library, 'id' | 'name'> {
  titles: readonly T[];
}

/** One library a filter offers, with how many of the page's titles it holds as
 * its note. */
export interface LibraryChoice {
  value: LibraryId;
  label: string;
  note: string;
}

/** A library filter: the libraries it offers, and the one the page is narrowed
 * to. */
export interface LibraryFilterControl {
  shelves: readonly Shelf[];
  value: LibraryId | undefined;
  onValueChange: (id: LibraryId | undefined) => void;
}

/** The choice that clears a library filter. */
export const ANY_LIBRARY = '*';

/** The icon of a library filter. */
export const LIBRARY_FILTER_ICON = 'library';

/** `titles` by the library they are in, in the order `libraries` lists them.
 * Empty while one library holds them all: there is then nothing to choose. */
export function shelvesOf<T extends Shelved>(
  titles: readonly T[],
  libraries: readonly Pick<Library, 'id' | 'name'>[],
): Shelf<T>[] {
  const held = new Map<LibraryId, T[]>(libraries.map(({ id }) => [id, []]));
  for (const title of titles) {
    held.get(title.library)?.push(title);
  }
  const shelves = libraries
    .map(({ id, name }) => ({ id, name, titles: held.get(id) ?? [] }))
    .filter((shelf) => shelf.titles.length > 0);
  return shelves.length > 1 ? shelves : [];
}

/** The library picked, or nothing when `id` names none that `shelves` offers. */
export function pickedShelf<S extends Shelf>(
  shelves: readonly S[],
  id: string | undefined,
): S | undefined {
  return shelves.find((shelf) => shelf.id === id);
}

/** The libraries a filter offers, in the order `shelves` lists them. */
export function libraryChoices(shelves: readonly Shelf[]): LibraryChoice[] {
  return shelves.map(({ id, name, titles }) => ({
    value: id,
    label: name,
    note: String(titles.length),
  }));
}
