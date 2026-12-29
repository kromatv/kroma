import { entryId, type HomeEntry } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, styles, type Theme, useLineKeys, useTheme } from '@kromatv/ui/kit';
import { arrowStep } from '#app/shared/layout/pager';
import type { Room } from '#app/shared/layout/section-room';
import { themeRamp } from '#app/shared/look/theme-ramp';
import { OpeningActions } from '../home/opening/opening-actions.component';
import { OpeningStops } from '../home/opening/opening-stops.component';
import { type SlidesSize, TitleSlides } from '../home/opening/title-slides.component';
import type { RowEntry } from '../home/row-entry';
import { SectionRoom } from '../home/shapes/section-room.component';
import { ShapeHeading } from '../home/shapes/shape-heading.component';
import { useTurns } from '../home/use-hero-pager.hook';

const MOST = 8;

const s = styles({
  section: { mt: 40, '@lg': { mt: 56 } },
  narrow: { h: 600 },
  wide: { h: 680 },
  heading: { absolute: true, start: 0, end: 0, top: 0 },
  actions: { w: '100%', maxW: 440 },
});

const melted = themeRamp((bg) => [
  `linear-gradient(0deg, ${bg('bg')} 0%, ${bg('bg/84')} 26%, ${bg('bg/38')} 48%, ${bg('bg/0')} 70%)`,
  `linear-gradient(180deg, ${bg('bg')} 0%, ${bg('bg/68')} 10%, ${bg('bg/15')} 24%, ${bg('bg/0')} 32%)`,
]);

const startRamp = themeRamp((bg) => [
  `linear-gradient(90deg, ${bg('bg/62')} 0%, ${bg('bg/0')} 52%)`,
]);

const SHADES = {
  narrow: melted,
  wide: (theme: Theme) => `${melted(theme)}, ${startRamp(theme)}`,
};

interface AlikeProps {
  rows: readonly RowEntry[];
  room: Room;
}

function useSlides(count: number) {
  const { page, turnTo, turnBy } = useTurns(count);
  const keys = useLineKeys();
  const onKeyDown = (event: Readonly<{ nativeEvent: { key: string } }>) =>
    turnBy(arrowStep(event.nativeEvent.key, keys));
  return { page, onPageChange: turnTo, onKeyDown };
}

interface FootProps extends Pick<AlikeProps, 'rows'> {
  page: number;
  size: SlidesSize;
  onSelect: (page: number) => void;
}

function Foot({ rows, page, size, onSelect }: Readonly<FootProps>) {
  const shown = rows[page];

  return (
    <>
      {shown ? (
        <OpeningActions
          entry={shown.entry}
          progress={null}
          variant="glass"
          style={size === 'narrow' ? s.actions : null}
        />
      ) : null}
      {rows.length > 1 ? (
        <OpeningStops entries={rows} page={page} turning={false} size={size} onSelect={onSelect} />
      ) : null}
    </>
  );
}

function Slides({ rows, room }: Readonly<AlikeProps>) {
  const title = useT()('content.similarTitles');
  const theme = useTheme();
  const slides = useSlides(rows.length);
  const size = room.wide ? 'wide' : 'narrow';
  const { margin, gutters } = room.across;

  return (
    <TitleSlides
      {...slides}
      entries={rows}
      title={title}
      size={size}
      level={3}
      inset={gutters}
      shade={SHADES[size](theme)}
      style={[s[size], margin]}
      foot={<Foot rows={rows} page={slides.page} size={size} onSelect={slides.onPageChange} />}
    >
      <Box style={[s.heading, gutters]} pointerEvents="none">
        <ShapeHeading>{title}</ShapeHeading>
      </Box>
    </TitleSlides>
  );
}

const rowsOf = (entries: readonly HomeEntry[]) =>
  entries.slice(0, MOST).map((entry, at): RowEntry => ({ entry, rank: at + 1, note: null }));

/** Titles like the one on screen as a slideshow, turned by a swipe, an arrow or a press on the next. */
export function AlikeTitles({ entries }: Readonly<{ entries: readonly HomeEntry[] }>) {
  if (entries.length === 0) {
    return null;
  }
  const rows = rowsOf(entries);
  return (
    <Box style={s.section}>
      <SectionRoom>
        {(room) => (
          <Slides key={rows.map(({ entry }) => entryId(entry)).join(' ')} rows={rows} room={room} />
        )}
      </SectionRoom>
    </Box>
  );
}
