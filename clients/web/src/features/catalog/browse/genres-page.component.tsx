import { GENRE_GAP, genreCellMin } from '@kromatv/app';
import { collectGenres, type GenreCount, genreShowcases } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, Grid } from '@kromatv/ui/kit';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GenreTile } from '#web/features/catalog/browse/genre-tile.component';
import { GenresFrame } from '#web/features/catalog/browse/genres-frame.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

function useCatalogueGenres() {
  const { catalogQueries } = useWebRuntime().queries;
  const { data: movies } = useSuspenseQuery(catalogQueries.moviesView());
  const { data: shows } = useSuspenseQuery(catalogQueries.showsView());
  return useMemo(() => {
    const catalogue = [...movies, ...shows];
    return { genres: collectGenres(catalogue), showcases: genreShowcases(catalogue) };
  }, [movies, shows]);
}

/** Every genre of the library, each under the picture of one of its titles. */
export function GenresPage() {
  const t = useT();
  const { genres, showcases } = useCatalogueGenres();
  return (
    <GenresFrame>
      {genres.length === 0 ? (
        <EmptyState.Root icon="category">
          <EmptyState.Title>{t('genres.empty')}</EmptyState.Title>
        </EmptyState.Root>
      ) : (
        <GenreGrid genres={genres} backdropOf={(slug) => showcases.get(slug)?.backdrop ?? null} />
      )}
    </GenresFrame>
  );
}

interface GenreGridProps {
  genres: readonly GenreCount[];
  backdropOf: (slug: string) => string | null;
}

function GenreGrid({ genres, backdropOf }: Readonly<GenreGridProps>) {
  const t = useT();
  const { width } = useWindowDimensions();
  return (
    <Box mt={24}>
      <Grid min={genreCellMin(width)} gap={GENRE_GAP}>
        {genres.map((genre) => (
          <GenreTile
            key={genre.slug}
            genre={genre}
            count={t('person.titleCount', { count: genre.count })}
            backdrop={backdropOf(genre.slug)}
          />
        ))}
      </Grid>
    </Box>
  );
}
