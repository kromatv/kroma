import { Box } from '@kromatv/ui/kit';
import { type ReactElement, type ReactNode, useRef } from 'react';
import { useRoom } from '#web/features/catalog/virtual-tile-grid.component';
import { TILE_ROW_GAP, tileColumns } from '#web/shared/lib/tile-layout';

const HEAD_ROWS = 2;

export interface SplitGridProps<T> {
  view: T[];
  renderGrid: (view: T[]) => ReactElement;
  insert?: ReactNode;
}

/** A browse page's grid with `insert` laid across it after its first two rows,
 * or under it when it holds no more than that. */
export function SplitGrid<T>({ view, renderGrid, insert }: Readonly<SplitGridProps<T>>) {
  const box = useRef<HTMLDivElement>(null);
  const head = tileColumns(useRoom(box)) * HEAD_ROWS;
  return (
    <div ref={box}>
      {renderGrid(view.slice(0, head))}
      <Box pt={TILE_ROW_GAP}>{insert}</Box>
      {renderGrid(view.slice(head))}
    </div>
  );
}
