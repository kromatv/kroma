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
  /** Drawn in place of the grid where it is not null. */
  empty: ReactNode;
}

/** A full screen of posters under `header`, over the art of the one the focus
 * is on. */
export function EntryGridScreen({ grid, header, empty }: Readonly<EntryGridScreenProps>) {
  const { cards, focused, menu } = grid;
  return (
    <Box fill bg="bg" overflow="hidden" isolate>
      <AmbientBackdrop entry={focused} />
      {header}
      {empty ?? (
        <TopFade backdrop={<AmbientLayers entry={focused} />}>
          <PosterGrid cards={cards} />
        </TopFade>
      )}
      {menu}
    </Box>
  );
}
