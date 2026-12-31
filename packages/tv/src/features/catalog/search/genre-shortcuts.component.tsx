import { useT } from '@kromatv/ui';
import { Box, Grid, Text } from '@kromatv/ui/kit';
import { GenreTile } from '#tv/features/catalog/genre-tile.component';
import { useLibraryGenres } from '#tv/features/catalog/library-genres.hook';

const MOST = 9;
const COLUMNS = 3;
const GAP = 12;
const ART_W = 320;
const ASPECT = 3;

/** The most common genres of the library, each a way to its titles without a word typed. */
export function GenreShortcuts({ width }: Readonly<{ width: number }>) {
  const t = useT();
  const { genres, showcases } = useLibraryGenres();
  if (genres.length === 0) {
    return null;
  }
  return (
    <Box gap={12}>
      <Text variant="overlineTv" color="textDim">
        {t('search.browseGenres')}
      </Text>
      <Grid columns={COLUMNS} width={width} gap={GAP}>
        {genres.slice(0, MOST).map((genre) => (
          <GenreTile
            key={genre.slug}
            genre={genre}
            showcases={showcases}
            artWidth={ART_W}
            aspect={ASPECT}
          />
        ))}
      </Grid>
    </Box>
  );
}
