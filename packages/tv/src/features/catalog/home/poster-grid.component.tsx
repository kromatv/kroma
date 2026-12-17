import { Grid, PosterCard, VirtualGrid } from '@kromatv/ui/kit';
import { memo } from 'react';
import { CONTENT_W, SCREEN_PAD, STAGE_W } from '#tv/shared/stage';

export interface GridCard {
  id: string;
  title: string;
  /** The word above the name saying what the tile is, or under a tile whose
   *  caption sits under the art, the quieter line below the name. Omit it in a
   *  grid that holds one kind, where every tile would repeat the same word. */
  overline?: string;
  /** Portrait art at the width of the cell the tile lands in: the column is
   *  measured, so the rendition asked for follows it. */
  poster: (width: number) => string | null;
  colors: [string, string];
  watched?: boolean;
  progress?: number | null;
  onClick: () => void;
  onLongPress?: () => void;
  onFocus?: () => void;
}

// The design's column: 1792px of content is 8 x 203px tiles plus 7 x 24px gaps.
// As a MINIMUM rather than a count, so the exact design lands on a 1920 panel
// and a window of any other width fits whole tiles instead of clipping them.
const TILE_MIN = 203;
const POSTER_RATIO = 3 / 2;
const GAP = 24;
const ROW_GAP = 32;

const posterAt = (card: GridCard, width: number) => card.poster(width);

interface GridTileProps {
  card: GridCard;
  width?: number;
  autoFocus?: boolean;
  caption?: 'fallback' | 'under';
}

function GridTile({ card, width, autoFocus, caption = 'fallback' }: Readonly<GridTileProps>) {
  return (
    <PosterCard
      autoFocus={autoFocus}
      title={card.title}
      overline={card.overline}
      caption={caption}
      art={card.poster(width ?? TILE_MIN)}
      tint={card.colors}
      watched={card.watched}
      width={width}
      // GridCard carries a percentage (the server's series-completion
      // figure); <PosterCard> takes a 0..1 ratio.
      progress={card.progress == null ? null : card.progress / 100}
      onPress={card.onClick}
      onLongPress={card.onLongPress}
      onFocus={card.onFocus}
    />
  );
}

function renderTile(c: GridCard, index: number, width: number) {
  // The grid's entry point. tvOS picks by geometry and the web engine by
  // DOM order without one, so neither lands where the design says.
  return <GridTile card={c} width={width} autoFocus={index === 0} />;
}

/** The 2:3 poster grid for the Films / Séries browse views. Virtualised: only the rows near the
 * viewport are mounted, so a 2000-title library costs the same as a 40-title one. */
function PosterGridImpl({ cards }: Readonly<{ cards: GridCard[] }>) {
  return (
    <VirtualGrid
      data={cards}
      min={TILE_MIN}
      ratio={POSTER_RATIO}
      gap={GAP}
      rowGap={ROW_GAP}
      px={SCREEN_PAD}
      pt={32}
      width={STAGE_W}
      art={posterAt}
      renderItem={renderTile}
    />
  );
}

// memo: the browse screens re-render on every focus move (the ambient header
// tracks the focused tile); an unchanged `cards` array must skip this subtree.
export const PosterGrid = memo(PosterGridImpl);

/** The same grid laid out whole, for a page that scrolls as one around it.
 *  Every tile is mounted, so it is for tens of titles, not a library. `entry`
 *  makes the first tile where the screen's focus starts. */
export function PagePosterGrid({
  cards,
  caption,
  entry,
}: Readonly<{ cards: GridCard[]; caption?: 'fallback' | 'under'; entry?: boolean }>) {
  return (
    <Grid width={CONTENT_W} min={TILE_MIN} gap={GAP} rowGap={ROW_GAP}>
      {cards.map((c, index) => (
        <GridTile key={c.id} card={c} caption={caption} autoFocus={entry && index === 0} />
      ))}
    </Grid>
  );
}
