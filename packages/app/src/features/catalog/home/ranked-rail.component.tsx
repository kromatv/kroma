import { entryPoster, entryTitle, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  Focusable,
  FocusRing,
  Img,
  motion,
  Numeral,
  numeralColumn,
  styles,
  tintGradient,
  useHover,
  useStyles,
  VirtualRail,
} from '@kromatv/ui/kit';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { posterWidth } from '#app/shared/layout/poster-width';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { railFrame } from './rail-frame';
import { heldPage, type RowEntry, titleTarget } from './row-entry';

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

const sDefinition = styles({
  hit: { row: true, align: 'flex-end' },
  numeral: { me: -TUCK, align: 'flex-end' },
  poster: {
    radius: 'sm',
    overflow: 'hidden',
    transitionProperty: 'transform',
    transitionDuration: `${motion.duration.base}ms`,
  },
  lifted: { transform: [{ translateY: motion.focusLift }] },
});

interface RankedTileProps {
  row: RowEntry;
  size: TileSize;
}

function RankedFace({ row, size, hovered }: Readonly<RankedTileProps & { hovered: boolean }>) {
  const s = useStyles(sDefinition);
  const { client, imageUrl } = useAppPlatform();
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
      <FocusRing lit={hovered} style={[s.poster, { width, height }, hovered ? s.lifted : null]}>
        <Img
          src={client && imageUrl(entryPoster(client, row.entry, width))}
          background={tintGradient(posterColors(titleTarget(row.entry).id))}
          fill
        />
      </FocusRing>
    </>
  );
}

function RankedTile({ row, size }: Readonly<RankedTileProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { TitleLink, TitleMenu, openTitle } = useAppPlatform();
  const { hovered, hoverProps } = useHover();
  const target = titleTarget(row.entry);

  return (
    <Box {...hoverProps}>
      <TitleMenu title={heldPage(row.entry)}>
        {(onLongPress) => (
          <Focusable
            label={`${t('content.rankOf', { rank: row.rank })}, ${entryTitle(row.entry)}`}
            onPress={() => openTitle(target)}
            onLongPress={onLongPress}
            style={s.hit}
            asChild
          >
            <TitleLink {...target}>
              <RankedFace row={row} size={size} hovered={hovered} />
            </TitleLink>
          </Focusable>
        )}
      </TitleMenu>
    </Box>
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
