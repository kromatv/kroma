import { genreLabel, hasGenre } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { libraryEntries, sortEntries } from '#tv/features/catalog/browse/browse-entries';
import { BrowseEmpty } from '#tv/features/catalog/browse/browse-empty.component';
import { EntryGridScreen } from '#tv/features/catalog/browse/entry-grid-screen.component';
import { useEntryGrid } from '#tv/features/catalog/browse/use-entry-grid.hook';
import { TITLE, UNDER_TOP_NAV } from '#tv/features/catalog/screen-style';
import { useParams } from '#tv/shared/navigation/router';
import { useConnection } from '#tv/shared/providers/connection';

function GenreHeader({ slug, count }: Readonly<{ slug: string; count: number }>) {
  const t = useT();
  return (
    <Box px={64} pt={UNDER_TOP_NAV} pb={24} gap={8}>
      <Text variant="overlineTv" color="accentText">
        {t('nav.genres')}
      </Text>
      <Text variant="hero" style={TITLE}>
        {genreLabel(t, slug)}
      </Text>
      <Text variant="labelTv" color="textMuted">
        {t('person.titleCount', { count })}
      </Text>
    </Box>
  );
}

/** Every film and series of the loaded catalogue in one genre (reached from
 * {@link TvGenres}), the best rated first. */
export function TvGenreGrid() {
  const { slug } = useParams('genre');
  const { movies, shows } = useConnection();
  const t = useT();
  const entries = useMemo(() => {
    const tagged = libraryEntries({ movies, shows }).filter(({ item }) => hasGenre(item, slug));
    return sortEntries(tagged, 'rating');
  }, [movies, shows, slug]);
  const grid = useEntryGrid(entries, slug);

  return (
    <EntryGridScreen
      grid={grid}
      header={<GenreHeader slug={slug} count={entries.length} />}
      empty={
        entries.length === 0 ? <BrowseEmpty icon="category" title={t('genres.empty')} /> : null
      }
    />
  );
}
