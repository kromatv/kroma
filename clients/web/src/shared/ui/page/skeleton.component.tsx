import { posterWidth, usePageWidth } from '@kromatv/app';
import {
  Box,
  classes,
  PageMain,
  PosterSkeleton,
  rhythm,
  Skeleton,
  styles,
  useStyles,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { PAGE_GUTTER, PageFrame } from '#web/shared/ui/page/page';
import { TileGrid } from '#web/shared/ui/posters/tile-grid.component';

export { CardSkeleton, Skeleton, TableSkeleton } from '@kromatv/ui/kit';

const LIST_ROWS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

const sDefinition = styles({
  homeBand: { width: '100%', height: '46vh', minHeight: 320 },
  detailBand: {
    position: 'relative',
    width: '100%',
    height: '56vh',
    minHeight: 384,
    overflow: 'hidden',
  },
});

/** A list's cards while it loads: `count` of them, at most six, each
 *  `height` tall, under whatever stands over the list. */
export function ListSkeleton({
  count,
  height,
  children,
}: Readonly<{ count: number; height: number; children?: ReactNode }>) {
  return (
    <Box gap={8}>
      {children}
      {LIST_ROWS.slice(0, count).map((row) => (
        <Skeleton key={row} w="100%" h={height} radius="lg" />
      ))}
    </Box>
  );
}

export function SkeletonRow({ count = 7 }: Readonly<{ count?: number }>) {
  return (
    <TileGrid>
      {(width) =>
        Array.from({ length: count }, (_, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- fixed-length placeholder grid
          <PosterSkeleton key={i} width={width} />
        ))
      }
    </TileGrid>
  );
}

export function RailSkeleton({ count = 7 }: Readonly<{ count?: number }>) {
  const tile = posterWidth(usePageWidth());
  return (
    <Box>
      <Skeleton h={24} w={208} mt={40} mb={20} />
      <Box row gap={rhythm.rowGap} overflow="hidden" py={16}>
        {Array.from({ length: count }, (_, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- fixed-length placeholder rail
          <PosterSkeleton key={i} width={tile} />
        ))}
      </Box>
    </Box>
  );
}

export function PageSkeleton({ rails = 3 }: Readonly<{ rails?: number }>) {
  const s = useStyles(sDefinition);

  return (
    <PageFrame>
      <div className={classes(s.homeBand)}>
        <Skeleton h="100%" w="100%" radius="xl" />
      </div>
      {Array.from({ length: rails }, (_, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- fixed-length placeholder rails
        <RailSkeleton key={i} />
      ))}
    </PageFrame>
  );
}

export function DetailSkeleton() {
  const s = useStyles(sDefinition);

  return (
    <PageMain>
      <Box pb={64}>
        <div className={classes(s.detailBand)}>
          <Skeleton h="100%" w="100%" radius={0} />
        </div>
        <Box px={PAGE_GUTTER}>
          <Skeleton h={40} w="40%" mt={-96} />
          <Box row gap={12} mt={16}>
            <Skeleton h={24} w={64} />
            <Skeleton h={24} w={64} />
            <Skeleton h={24} w={96} />
          </Box>
          <Box mt={24} maxW={672}>
            <Skeleton shape="text" lines={3} />
          </Box>
          <Box row gap={12} mt={32}>
            <Skeleton h={48} w={144} radius="xl" />
            <Skeleton h={48} w={48} radius="xl" />
          </Box>
          <RailSkeleton count={6} />
        </Box>
      </Box>
    </PageMain>
  );
}
