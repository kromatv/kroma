import { Box, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactElement } from 'react';
import type { ViewStyle } from 'react-native';
import { POSTER_GAP } from '#mobile/lib/poster-columns';
import { spacing } from '#mobile/lib/theme';
import { type CardModel, PosterCard } from './cards';

/** Titles set after a grid's own, under their heading, in the grid's columns.
 *  They are laid out whole, so keep them to tens of titles. */
export interface GridSection {
  heading: ReactElement;
  cards: CardModel[];
}

/** What a poster grid sets after its rows: `more` in the grid's `cols` columns
 *  of `cardW` posters, else `footer`. `bleed` takes a block back to the
 *  screen's edges. */
export function GridFooter({
  footer,
  more,
  bleed,
  cols,
  cardW,
}: Readonly<{
  footer?: ReactElement;
  more?: GridSection;
  bleed: ViewStyle;
  cols: number;
  cardW: number;
}>) {
  if (!more) {
    return footer ? <Box style={bleed}>{footer}</Box> : null;
  }
  return (
    <>
      <Box style={bleed}>{more.heading}</Box>
      <SectionCells cards={more.cards} cols={cols} cardW={cardW} />
    </>
  );
}

function SectionCells({
  cards,
  cols,
  cardW,
}: Readonly<{ cards: CardModel[]; cols: number; cardW: number }>) {
  const s = useStyles(sDefinition);
  const column: ViewStyle = { width: `${100 / cols}%` };
  return (
    <Box style={s.wrap}>
      {cards.map((card) => (
        <Box key={card.key} style={[s.cell, column]}>
          <PosterCard card={card} width={cardW} labelled />
        </Box>
      ))}
    </Box>
  );
}

const sDefinition = styles({
  cell: { px: POSTER_GAP / 2, pb: spacing.md },
  wrap: { row: true, wrap: true },
});
