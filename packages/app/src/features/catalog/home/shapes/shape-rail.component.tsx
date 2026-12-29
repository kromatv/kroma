import { Box, RING_ROOM, VirtualRail } from '@kromatv/ui/kit';
import type { ReactElement } from 'react';
import type { RowEdges } from '#app/shared/layout/section-room';

interface ShapeRailProps<T> {
  data: readonly T[];
  /** The tile's own width, without the gap after it. */
  tileWidth: number;
  gap: number;
  /** How far it runs, and where its two ends stop. */
  edges: RowEdges;
  onIndexChange?: (index: number) => void;
  /** A swipe goes to the next tile and no further. */
  oneByOne?: boolean;
  renderItem: (item: T, index: number) => ReactElement;
}

/** A shape's row of tiles, as tall as its tiles, with room around them for a focus ring. */
export function ShapeRail<T>({ tileWidth, edges, ...rail }: Readonly<ShapeRailProps<T>>) {
  return (
    <Box style={edges.margin}>
      <VirtualRail
        {...rail}
        itemWidth={tileWidth + rail.gap}
        contentStyle={{ ...edges.gutters, paddingVertical: RING_ROOM }}
      />
    </Box>
  );
}
