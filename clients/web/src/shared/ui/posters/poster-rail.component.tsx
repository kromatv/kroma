import { posterWidth, usePageWidth } from '@kromatv/app';
import {
  Box,
  rhythm,
  type StyleScope,
  sharedStyle,
  styles,
  useStyleScope,
  useStyles,
  useThemeVersion,
  VirtualRail,
} from '@kromatv/ui/kit';
import type { ReactElement } from 'react';

const RAIL_GAP = rhythm.rowGap;
const RAIL_PAD = 12;

const railDefinition = styles({ content: { py: RAIL_PAD } });

const railHeight = (height: number, scope: StyleScope) =>
  sharedStyle(`poster-rail:${height}`, { height }, scope);

export interface PosterRailProps<T> {
  data: readonly T[];
  renderItem: (item: T, index: number) => ReactElement;
  extraHeight?: number;
  onEndReached?: () => void;
}

export function PosterRail<T>({
  data,
  renderItem,
  extraHeight = 0,
  onEndReached,
}: Readonly<PosterRailProps<T>>) {
  const scope = useStyleScope();
  useThemeVersion();

  const rail = useStyles(railDefinition);
  const tile = posterWidth(usePageWidth());

  return (
    <VirtualRail
      data={data}
      itemWidth={tile + RAIL_GAP}
      gap={RAIL_GAP}
      style={railHeight(Math.round(tile * 1.5) + extraHeight + RAIL_PAD * 2, scope)}
      contentStyle={rail.content}
      onEndReached={onEndReached}
      renderItem={(item, index) => (
        <Box w="100%" maxW={tile} self="center">
          {renderItem(item, index)}
        </Box>
      )}
    />
  );
}
