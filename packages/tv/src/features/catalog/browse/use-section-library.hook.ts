import type { KromaClient } from '@kromatv/client';
import type { Library, LibraryId } from '@kromatv/client/media';
import {
  type LibraryFilterControl,
  pickedShelf,
  type Shelf,
  type Shelved,
  shelvesOf,
} from '@kromatv/core';
import { useState } from 'react';
import type { BrowseKind } from '#tv/features/catalog/browse/browse-entries';
import { useAnswer } from '#tv/shared/use-answer.hook';

/** The library a browse section is narrowed to: its filter, the `titles` of the
 * section that library holds, or all of them, and the name of what the other
 * filters are picked for, which changes with each library picked. */
export interface SectionLibrary<T> {
  filter: LibraryFilterControl;
  titles: readonly T[];
  section: string;
}

interface Picked {
  kind: BrowseKind;
  library?: LibraryId;
  turn: number;
}

const askLibraries = (client: KromaClient) => client.media.libraries();

const askNothing = () => new Promise<Library[]>(() => undefined);

function useShelves<T extends Shelved>(kind: BrowseKind, titles: readonly T[]): Shelf<T>[] {
  const several = kind !== 'mylist' && titles.some(({ library }) => library !== titles[0]?.library);
  const { value: libraries } = useAnswer(several ? askLibraries : askNothing, null);
  return several ? shelvesOf(titles, libraries ?? []) : [];
}

/** The library filter of one browse section, which offers the libraries its
 * titles come from. The viewer's list has none, and the names are asked for
 * only when the titles come from several. Another section starts with every
 * library. */
export function useSectionLibrary<T extends Shelved>(
  kind: BrowseKind,
  titles: readonly T[],
): SectionLibrary<T> {
  const [picked, setPicked] = useState<Picked>({ kind, turn: 0 });
  const shelves = useShelves(kind, titles);
  const shelf = picked.kind === kind ? pickedShelf(shelves, picked.library) : undefined;
  return {
    filter: {
      shelves,
      value: shelf?.id,
      onValueChange: (library) => setPicked(({ turn }) => ({ kind, library, turn: turn + 1 })),
    },
    titles: shelf?.titles ?? titles,
    section: `${kind}:${picked.turn}`,
  };
}
