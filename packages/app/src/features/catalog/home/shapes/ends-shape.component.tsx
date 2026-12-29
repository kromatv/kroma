import {
  clockParts,
  entryId,
  entryLengthMs,
  entryTitle,
  groupsOf,
  titleRuntime,
} from '@kromatv/core';
import { useEndsAt, useT } from '@kromatv/ui';
import { Box, styles, Text, useTheme, Veil } from '@kromatv/ui/kit';
import { themeRamp } from '#app/shared/look/theme-ramp';
import type { RowEntry } from '../row-entry';
import { TileArt, TitleTile } from '../title-tile.component';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 12;
const TILE = { narrow: { width: 172, rows: 2 }, wide: { width: 268, rows: 1 } } as const;

const s = styles({
  column: { gap: GAP, w: '100%' },
  tile: { w: '100%', h: 124, radius: 'xl', '@lg': { h: 196 } },
  clock: { row: true, align: 'baseline', gap: 6 },
  words: { fill: true, px: 14, py: 12, justify: 'space-between', '@lg': { p: 18 } },
});

const endsRamp = themeRamp((shade) => [
  `linear-gradient(90deg, ${shade('surface2')} 0%, ${shade('surface2/90')} 38%, ${shade('surface2/30')} 100%)`,
]);

const EndsClock = ({ time }: Readonly<{ time: string }>) =>
  clockParts(time).map(({ text, figures }) => (
    <Text key={text} variant={figures ? 'h1' : 'label'}>
      {text}
    </Text>
  ));

function EndsTile({ row, width }: Readonly<{ row: RowEntry; width: number }>) {
  const t = useT();
  const ramp = endsRamp(useTheme());
  const { entry } = row;
  const time = useEndsAt(entryLengthMs(entry));
  const title = entryTitle(entry);

  return (
    <TitleTile row={row} label={`${title}, ${t('content.endsAtShort', { time })}`}>
      {(hovered) => (
        <TileArt row={row} art="backdrop" width={width} hovered={hovered} style={s.tile}>
          <Veil ramp={ramp} />
          <Box style={s.words}>
            <Box style={s.clock}>
              <EndsClock time={time} />
            </Box>
            <Box>
              <Text variant="label" lines={1}>
                {title}
              </Text>
              <Text variant="meta" color="text/80" lines={1}>
                {entry.type === 'movie' ? titleRuntime(t, entry.item) : null}
              </Text>
            </Box>
          </Box>
        </TileArt>
      )}
    </TitleTile>
  );
}

const timed = (entries: readonly RowEntry[]) =>
  entries.filter(({ entry }) => entryLengthMs(entry) > 0);

/** Films that end tonight: each with the time it would, were it started now. */
export function EndsShape({ renderHeading, entries }: Readonly<ShapeProps>) {
  const t = useT();

  return (
    <SectionRoom>
      {({ wide, across }) => {
        const { width, rows } = wide ? TILE.wide : TILE.narrow;
        return (
          <>
            {renderHeading(t('content.endsIfNow'))}
            <ShapeRail
              data={groupsOf(timed(entries), rows)}
              tileWidth={width}
              gap={GAP}
              edges={across}
              renderItem={(column) => (
                <Box style={s.column}>
                  {column.map((row) => (
                    <EndsTile key={entryId(row.entry)} row={row} width={width} />
                  ))}
                </Box>
              )}
            />
          </>
        );
      }}
    </SectionRoom>
  );
}
