import { useFocusNav } from '@kromatv/ui/kit';
import { type ReactNode, useMemo } from 'react';
import { useFocusedEntry } from '#tv/features/catalog/browse/use-focused-entry.hook';
import type { CatalogEntry } from '#tv/features/catalog/home/ambient-backdrop.component';
import { entryCard } from '#tv/features/catalog/home/entry-card';
import type { GridCard } from '#tv/features/catalog/home/poster-grid.component';
import { useTitleMenu } from '#tv/features/catalog/title-menu.hook';
import { useClient, useNav } from '#tv/shared/navigation/router';

export interface EntryGrid {
  cards: GridCard[];
  focused: CatalogEntry | null;
  menu: ReactNode;
}

/** What a tile says besides its art and its name. */
export type TileFace = (entry: CatalogEntry) => Pick<GridCard, 'overline' | 'watched'>;

const PLAIN: TileFace = () => ({});

/** A browse screen's grid under the remote: a tile for each entry, the entry
 * the focus is on, and the menu a held OK opens, which Back closes before it
 * leaves the screen. The focus starts over when `section` changes. */
export function useEntryGrid(
  entries: readonly CatalogEntry[],
  section: string,
  face: TileFace = PLAIN,
): EntryGrid {
  const client = useClient();
  const nav = useNav();
  const { open: openMenu, onBack, menu } = useTitleMenu(nav.back);
  useFocusNav({ onBack, resetKey: section });
  const [focused, focus] = useFocusedEntry(entries, section);
  const cards = useMemo(
    () =>
      entries.map((entry) => ({
        ...entryCard(entry, { client, nav, openMenu, focus }),
        ...face(entry),
      })),
    [entries, client, nav, openMenu, focus, face],
  );
  return { cards, focused, menu };
}
