import { useCallback, useState } from 'react';
import type { CatalogEntry } from '#tv/features/catalog/home/ambient-backdrop.component';

/** The entry the focus is on in the grid of one `section`, the first of them
 * until a tile says it has it, and the way for a tile to say so. */
export function useFocusedEntry(
  entries: readonly CatalogEntry[],
  section: string,
): [CatalogEntry | null, (id: string) => void] {
  const [held, setHeld] = useState<{ section: string; id: string } | null>(null);
  const focus = useCallback(
    (id: string) =>
      setHeld((now) => (now?.section === section && now.id === id ? now : { section, id })),
    [section],
  );
  const focusId = held?.section === section ? held.id : null;
  return [entries.find(({ item }) => item.id === focusId) ?? entries[0] ?? null, focus];
}
