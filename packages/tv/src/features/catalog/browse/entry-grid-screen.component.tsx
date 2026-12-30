import { Box, TopFade } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { EntryGrid } from '#tv/features/catalog/browse/use-entry-grid.hook';
import {
  AmbientBackdrop,
  AmbientLayers,
} from '#tv/features/catalog/home/ambient-backdrop.component';
import { PosterGrid } from '#tv/features/catalog/home/poster-grid.component';

interface EntryGridScreenProps {
  grid: EntryGrid;
  header: ReactNode;
  empty: ReactNode;
}

/** A full screen of posters under `header`, over the art of the one the focus
 * is on. */
export function EntryGridScreen({ grid, header, empty }: Readonly<EntryGridScreenProps>) {
  const { entries, cardOf, focused, menu, start, onScrolledChange } = grid;
  return (
    <Box fill bg="bg" overflow="hidden" isolate>
      <AmbientBackdrop entry={focused} />
      {header}
      {empty ?? (
        <TopFade backdrop={<AmbientLayers entry={focused} />}>
          <PosterGrid
            ref={start}
            entries={entries}
            cardOf={cardOf}
            onScrolledChange={onScrolledChange}
          />
        </TopFade>
      )}
      {menu}
    </Box>
  );
}
