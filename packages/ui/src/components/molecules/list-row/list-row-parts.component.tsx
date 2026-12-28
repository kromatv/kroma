import type { ReactNode } from 'react';
import type { ViewProps } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { useDirection } from '#ui/lib/language/direction';
import { lineStartOf } from '#ui/lib/language/line-start';
import { useListRow } from './list-row-context';

/** The head of the row, for media rather than a glyph: an <Avatar>, a poster
 *  thumb, a module icon, a <StatusDot>, a <Spinner>. `<ListRow.Root icon>` is
 *  the sugar for the kit's icon well. */
function Leading({ children }: Readonly<{ children: ReactNode }>) {
  useListRow('Leading');
  // No box: media, an image and a glyph are all `flex-shrink: 0` already.
  return children;
}

interface LabelProps {
  /** The language the title is written in, where it is not the interface's,
   *  as `<Text lang>` takes it. */
  lang?: string;
  /** Where it is cut. Two lines by default; one for a list that recycles rows
   *  of a set height. */
  lines?: number;
  children: ReactNode;
}

/** The row's title. Written first, its plain text is the row's accessible name. */
function Label({ lang, lines = 2, children }: Readonly<LabelProps>) {
  const { slots } = useListRow('Label');
  const layout = useDirection();
  const textAlign = lang ? lineStartOf(lang, layout) : undefined;
  return (
    <Text lines={lines} lang={lang} textAlign={textAlign} style={slots.label}>
      {children}
    </Text>
  );
}

interface HintProps {
  /** Clamp to N lines with an ellipsis. Unclamped by default. */
  lines?: number;
  children: ReactNode;
}

/** The quieter second line: the fact that settles the row. */
function Hint({ lines, children }: Readonly<HintProps>) {
  const { slots } = useListRow('Hint');
  return (
    <Text color="textDim" lines={lines} style={slots.hint}>
      {children}
    </Text>
  );
}

interface TrailingProps {
  /** Lets the tail give up width so a long value truncates instead of pushing
   *  the row wider. Off by default: a face, a badge or a chevron has one size
   *  and must keep it. */
  shrink?: boolean;
  children: ReactNode;
}

/** The tail of the row: a value, a <Badge>, a <SwitchFace>. A <ListRow.Root> is
 *  the one focus stop, so an indicator here is a face and never a control; a
 *  <ListRow.Line> holds its controls here. Given one, a row drops the chevron
 *  it otherwise draws when it leads somewhere. */
function Trailing({ shrink = false, children }: Readonly<TrailingProps>) {
  const { metrics } = useListRow('Trailing');
  return (
    <Box row align="center" shrink={shrink ? 1 : 0} minW={shrink ? 0 : undefined} gap={metrics.gap}>
      {children}
    </Box>
  );
}

const LABEL_ROOM = 144;
const WRAPPED_GAP = 8;

interface MiddleProps {
  content: ReactNode;
  trailing: readonly ReactNode[];
  gap: number;
  pointerEvents?: ViewProps['pointerEvents'];
}

/** The row between its head and its chevron: the words, then the tail. Where
 *  the tail would leave the words less than a readable width, it goes under
 *  them rather than squeezing the title to a letter. */
function Middle({ content, trailing, gap, pointerEvents }: Readonly<MiddleProps>) {
  if (trailing.length === 0) {
    return (
      <Box flex minW={0} gap={2} pointerEvents={pointerEvents}>
        {content}
      </Box>
    );
  }
  return (
    <Box
      flex
      minW={0}
      row
      wrap
      align="center"
      gapX={gap}
      gapY={WRAPPED_GAP}
      pointerEvents={pointerEvents}
    >
      <Box grow={1} shrink={1} basis={0} minW={LABEL_ROOM} gap={2} pointerEvents={pointerEvents}>
        {content}
      </Box>
      {trailing}
    </Box>
  );
}

export type { HintProps, LabelProps, TrailingProps };
export { Hint, Label, Leading, Middle, Trailing };
