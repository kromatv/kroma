import { Box } from '#ui/components/atoms/box';
import { cellWidth } from '#ui/components/atoms/grid';
import { Text } from '#ui/components/atoms/text';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import { FOCUS_SCALE, playerStyle } from '#ui/components/organisms/player/lib/style';
import {
  UP_NEXT_COLUMNS,
  UP_NEXT_GAP,
  UpNextCard,
  type UpNextItem,
  UpNextLine,
} from '#ui/components/organisms/player/parts/up-next-card';
import { RING_ROOM, styles, useBreakpoint } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { FocusScroll } from '#ui/lib/scroll/focus-scroll.component';
import { maskImage } from '#ui/lib/style/css';
import { useT } from '#ui/services/i18n';
import { peekOf, type UpNextSection } from './up-next-sections';

// The list runs under the header rather than stopping at it, so it fades out as
// it goes: a hard cut reads as a row sliced in half.
const TOP_FADE = maskImage('linear-gradient(180deg, transparent 0, #000 40px)');

const GROUP_GAP = 26;

const sDefinition = styles({
  list: { flex: true, minH: 0 },
  grid: { gap: { base: 24, md: 32 } },
  group: { gap: { base: 14, md: GROUP_GAP } },
  row: { row: true, align: 'flex-start', gap: UP_NEXT_GAP },
});

// What a focused card needs above it: its ring stands RING_ROOM off the still
// and the focus scale grows the still upwards by half its extra height. Twice
// that, so a parked row is visibly clear of the edge.
function headroomFor(cardWidth = 0): number {
  const grown = ((cardWidth * 9) / 16) * ((FOCUS_SCALE - 1) / 2);
  return Math.ceil((RING_ROOM + grown) * 2);
}

interface SheetGridProps {
  /** Every group of the sheet; a parked one draws only their first line. */
  sections: readonly UpNextSection[];
  live: boolean;
  /** What the sheet keeps from the edges of the stage, as the controls do. */
  gutter: number;
  /** The measured width of a line, 0 until it has been laid out. */
  rowWidth: number;
  onRowWidth: (width: number) => void;
  onPlay: (item: UpNextItem) => void;
}

/** The scrolling grid the remote walks as one flat list, or the picture of it a
 * parked sheet shows. */
export function SheetGrid({ sections, gutter, rowWidth, ...group }: Readonly<SheetGridProps>) {
  const drawn = group.live ? sections : peekOf(sections);
  const s = useStyles(sDefinition);
  const width = rowWidth > 0 ? cellWidth(rowWidth, UP_NEXT_COLUMNS, UP_NEXT_GAP) : undefined;
  const headroom = headroomFor(width);
  return (
    <FocusScroll
      style={[s.list, TOP_FADE]}
      offsetFromStart={headroom}
      contentStyle={{ paddingHorizontal: gutter, paddingTop: headroom, paddingBottom: 72 }}
    >
      <FocusColumn grid style={s.grid}>
        {drawn.map((section, at) => (
          <SheetGroup
            key={section.title}
            {...group}
            section={section}
            titled={sections.length > 1}
            width={width}
            first={at === 0}
          />
        ))}
      </FocusColumn>
    </FocusScroll>
  );
}

interface SheetRowProps extends Pick<SheetGridProps, 'live' | 'onPlay'> {
  row: readonly UpNextItem[];
  width: number | undefined;
  /** Holds the card the remote opens on. */
  first: boolean;
}

interface SheetGroupProps extends Omit<SheetRowProps, 'row'>, Pick<SheetGridProps, 'onRowWidth'> {
  section: UpNextSection;
  titled: boolean;
}

function SheetGroup({ section, titled, onRowWidth, first, ...cards }: Readonly<SheetGroupProps>) {
  const s = useStyles(sDefinition);
  const { eyebrow } = useStyles(playerStyle);
  const sized = useChromeText();
  const t = useT();
  return (
    <Box style={s.group} onLayout={(event) => onRowWidth(event.nativeEvent.layout.width)}>
      {titled ? <Text style={[eyebrow, sized('eyebrow')]}>{t(section.title)}</Text> : null}
      {section.rows.map((row, line) => (
        <SheetRow
          // The line's position IS its identity: the items in it move as the
          // data does, the line does not.
          // oxlint-disable-next-line react/no-array-index-key -- see above
          key={line}
          {...cards}
          row={row}
          first={first && line === 0}
        />
      ))}
    </Box>
  );
}

function SheetRow({ row, width, first, live, onPlay }: Readonly<SheetRowProps>) {
  const s = useStyles(sDefinition);
  const phone = useBreakpoint() === 'base';
  return (
    <FocusRegion style={s.row}>
      {row.map((item, column) => {
        const card = {
          item,
          interactive: live,
          autoFocus: live && first && column === 0,
          onActivate: onPlay,
        };
        return phone ? (
          <UpNextLine key={item.id} {...card} />
        ) : (
          <UpNextCard key={item.id} {...card} width={width} />
        );
      })}
    </FocusRegion>
  );
}
