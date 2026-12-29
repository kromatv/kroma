import {
  entryId,
  entryTitle,
  type MosaicLook,
  type MosaicPlace,
  mosaicHeight,
  mosaicPlaces,
} from '@kromatv/core';
import { ArtScrim, Box, styles, Text } from '@kromatv/ui/kit';
import type { RowEntry } from '../row-entry';
import { TileArt, TitleTile } from '../title-tile.component';

const GAP = 12;
const LARGE = 300;
const SHORT_TITLE = 32;

const s = styles({
  block: { mx: -GAP / 2, my: -GAP / 2 },
  place: { absolute: true, p: GAP / 2 },
  fill: { w: '100%', h: '100%' },
  art: { w: '100%', h: '100%', radius: 'xl' },
  words: { absolute: true, start: 14, end: 12, bottom: 12, gap: 2 },
});

const percent = (share: number): `${number}%` => `${share * 100}%`;

function MosaicWords({ row, width }: Readonly<{ row: RowEntry; width: number }>) {
  const title = entryTitle(row.entry);
  const large = width > LARGE && title.length <= SHORT_TITLE;

  return (
    <Box style={s.words}>
      <Text variant={large ? 'subheading' : 'cardTitle'} color="white" lines={3} onArt>
        {title}
      </Text>
      {row.note ? (
        <Text variant="meta" color="white/85" lines={1} onArt>
          {row.note}
        </Text>
      ) : null}
    </Box>
  );
}

interface MosaicTileProps {
  row: RowEntry;
  at: MosaicPlace;
  /** How wide the whole mosaic is. */
  across: number;
}

function MosaicTile({ row, at, across }: Readonly<MosaicTileProps>) {
  const width = across * at.width;
  const spoken = [entryTitle(row.entry), row.note].filter(Boolean).join(', ');
  const box = {
    start: percent(at.start),
    top: percent(at.top),
    width: percent(at.width),
    height: percent(at.height),
  };

  return (
    <Box style={[s.place, box]}>
      <TitleTile row={row} label={spoken} style={s.fill} hitStyle={s.fill}>
        {(hovered) => (
          <TileArt row={row} art="backdrop" width={width} hovered={hovered} style={s.art}>
            <ArtScrim variant="deep" />
            <MosaicWords row={row} width={width} />
          </TileArt>
        )}
      </TitleTile>
    </Box>
  );
}

interface MosaicBlockProps {
  rows: readonly RowEntry[];
  look: MosaicLook;
  across: number;
}

/** Titles laid together as one mosaic of their pictures, `across` wide. */
export function MosaicBlock({ rows, look, across }: Readonly<MosaicBlockProps>) {
  const places = mosaicPlaces(look, rows.length);

  return (
    <Box style={s.block} h={mosaicHeight(look, across) + GAP}>
      {rows.map((row, index) => {
        const at = places[index];
        return at ? (
          <MosaicTile key={entryId(row.entry)} row={row} at={at} across={across} />
        ) : null;
      })}
    </Box>
  );
}
