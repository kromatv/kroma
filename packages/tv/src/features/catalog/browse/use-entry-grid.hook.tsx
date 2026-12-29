import { type GridHandle, useFocusNav } from '@kromatv/ui/kit';
import type { ReactNode, RefObject } from 'react';
import { useFocusedEntry } from '#tv/features/catalog/browse/use-focused-entry.hook';
import type { CatalogEntry } from '#tv/features/catalog/home/ambient-backdrop.component';
import { entryCard } from '#tv/features/catalog/home/entry-card';
import type { GridCard } from '#tv/features/catalog/home/poster-grid.component';
import { useTitleMenu } from '#tv/features/catalog/title-menu.hook';
import { useClient, useNav } from '#tv/shared/navigation/router';
import { useTopFirst } from '#tv/shared/navigation/top-first.hook';

export interface EntryGrid {
  entries: readonly CatalogEntry[];
  cardOf: (entry: CatalogEntry) => GridCard;
  focused: CatalogEntry | null;
  menu: ReactNode;
  start: RefObject<GridHandle | null>;
  onScrolledChange: (scrolled: boolean) => void;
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
  const { start, onScrolledChange, ...top } = useTopFirst<GridHandle>(nav.back);
  const { open: openMenu, onBack, menu } = useTitleMenu(top.onBack);
  useFocusNav({ onBack, resetKey: section });
  const [focused, focus] = useFocusedEntry(entries, section);
  const on = { client, nav, openMenu, focus };
  const cardOf = (entry: CatalogEntry) => ({ ...entryCard(entry, on), ...face(entry) });
  return { entries, cardOf, focused, menu, start, onScrolledChange };
}
