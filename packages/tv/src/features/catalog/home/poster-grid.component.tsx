import { Grid, PosterCard, VirtualGrid, type VirtualGridProps } from '@kromatv/ui/kit';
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

// A minimum, not a count: 1920 gives the design's 8 tiles of 203 px, and any other width whole
// tiles.
const TILE_MIN = 203;
const POSTER_RATIO = 3 / 2;
const GAP = 24;
const ROW_GAP = 32;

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
      // The card has a percentage, <PosterCard> takes 0 to 1.
      progress={card.progress == null ? null : card.progress / 100}
      onPress={card.onClick}
      onLongPress={card.onLongPress}
      onFocus={card.onFocus}
    />
  );
}

interface PosterGridProps<T> extends Pick<VirtualGridProps<T>, 'ref' | 'onScrolledChange'> {
  entries: readonly T[];
  /** Makes an entry's tile. Asked for the tiles near the screen only, so a
   *  whole library costs no more than a page of it. */
  cardOf: (entry: T) => GridCard;
}

/** A windowed grid of posters that fills the screen under it, for a library of any length. */
export function PosterGrid<T>({ entries, cardOf, ...page }: Readonly<PosterGridProps<T>>) {
  return (
    <VirtualGrid
      {...page}
      data={entries}
      min={TILE_MIN}
      ratio={POSTER_RATIO}
      gap={GAP}
      rowGap={ROW_GAP}
      px={SCREEN_PAD}
      pt={32}
      width={STAGE_W}
      art={(entry, width) => cardOf(entry).poster(width)}
      renderItem={(entry, index, width) => (
        // tvOS picks an entry point by geometry and the web by DOM order, so it is stated.
        <GridTile card={cardOf(entry)} width={width} autoFocus={index === 0} />
      )}
    />
  );
}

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
