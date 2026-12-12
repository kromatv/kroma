import type { MediaCard, Show } from '@kromatv/client/media';
import { type GenreCount, genreColors, genreLabel, genreSegment, genreTint } from '@kromatv/core';
import {
  CategoryTile,
  cellWidth,
  columnsFor,
  Grid,
  genreIcon,
  tintGradient,
} from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useT } from '#mobile/lib/i18n';
import { useGutters, usePageWidth } from '#mobile/lib/layout';
import { useClient } from '#mobile/lib/session';

const GAP = 12;
const CELL_SHARE = 0.22;
const CELL_MIN = 160;
const CELL_MAX = 304;

interface GenreTileProps {
  genre: GenreCount;
  showcase: MediaCard | Show | undefined;
  cellW: number;
}

function GenreTile({ genre, showcase, cellW }: Readonly<GenreTileProps>) {
  const t = useT();
  const client = useClient();
  const router = useRouter();
  return (
    <CategoryTile
      size="md"
      aspect={3 / 2}
      label={genreLabel(t, genre.name)}
      icon={genreIcon(genre.slug)}
      meta={t('person.titleCount', { count: genre.count })}
      art={showcase ? client.media.artwork.backdropFor(showcase, cellW) : null}
      background={tintGradient(genreColors(genre.slug))}
      wash={genreTint(genre.slug)}
      onPress={() => router.push(`/genre/${genreSegment(genre.slug)}`)}
    />
  );
}

/** The library's genres as artwork tiles, on the same tile the web and the
 *  television draw, each opening its genre's page. Cells hold between a
 *  phone's pair of columns and a desktop's cap. */
export function GenreTiles({
  genres,
  showcases,
}: Readonly<{ genres: readonly GenreCount[]; showcases: ReadonlyMap<string, MediaCard | Show> }>) {
  const width = usePageWidth();
  const gutters = useGutters();
  const room = width - gutters.left - gutters.right;
  const min = Math.round(Math.min(Math.max(width * CELL_SHARE, CELL_MIN), CELL_MAX));
  const cellW = cellWidth(room, columnsFor(room, min, GAP), GAP);
  return (
    <Grid min={min} gap={GAP} width={room}>
      {genres.map((genre) => (
        <GenreTile
          key={genre.slug}
          genre={genre}
          showcase={showcases.get(genre.slug)}
          cellW={cellW}
        />
      ))}
    </Grid>
  );
}
