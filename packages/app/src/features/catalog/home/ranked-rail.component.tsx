import { entryTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Numeral, numeralColumn, styles, VirtualRail } from '@kromatv/ui/kit';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { posterWidth } from '#app/shared/layout/poster-width';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { railFrame } from './rail-frame';
import type { RowEntry } from './row-entry';
import { TileArt, TitleTile } from './title-tile.component';

const RANKED_CAP = 10;
const NUMERAL_SHARE = 0.72;
const TUCK = 14;
const GAP = 16;

interface TileSize {
  width: number;
  height: number;
  numeral: number;
  column: number;
}

function useTileSize(): TileSize {
  const width = posterWidth(usePageWidth());
  const height = Math.round(width * 1.5);
  const numeral = Math.round(height * NUMERAL_SHARE);
  return { width, height, numeral, column: numeralColumn(numeral) };
}

const s = styles({
  hit: { row: true, align: 'flex-end' },
  numeral: { me: -TUCK, align: 'flex-end' },
  poster: { radius: 'sm' },
});

interface RankedTileProps {
  row: RowEntry;
  size: TileSize;
}

function RankedFace({ row, size, hovered }: Readonly<RankedTileProps & { hovered: boolean }>) {
  const { width, height } = size;

  return (
    <>
      <Box style={s.numeral} w={size.column}>
        <Numeral
          value={row.rank}
          height={size.numeral}
          maxWidth={size.column}
          color={hovered ? 'accent' : 'textDim'}
        />
      </Box>
      <TileArt
        row={row}
        art="poster"
        width={width}
        hovered={hovered}
        style={[s.poster, { width, height }]}
      />
    </>
  );
}

function RankedTile({ row, size }: Readonly<RankedTileProps>) {
  const t = useT();

  return (
    <TitleTile
      row={row}
      label={`${t('content.rankOf', { rank: row.rank })}, ${entryTitle(row.entry)}`}
      hitStyle={s.hit}
      lift="page"
    >
      {(hovered) => <RankedFace row={row} size={size} hovered={hovered} />}
    </TitleTile>
  );
}

/** A countdown rail of the first ten titles, each poster over the numeral of its rank. */
export function RankedRail({ entries }: Readonly<{ entries: readonly RowEntry[] }>) {
  const { PageGutters } = useAppPlatform();
  const size = useTileSize();

  return (
    <PageGutters>
      {(gutters) => (
        <VirtualRail
          data={entries.slice(0, RANKED_CAP)}
          itemWidth={size.column - TUCK + size.width + GAP}
          gap={GAP}
          {...railFrame(size.height, gutters)}
          renderItem={(row) => <RankedTile row={row} size={size} />}
        />
      )}
    </PageGutters>
  );
}
