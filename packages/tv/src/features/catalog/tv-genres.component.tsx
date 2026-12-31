import { useT } from '@kromatv/ui';
import {
  Box,
  FocusScroll,
  genreIcon,
  Grid,
  styles,
  Text,
  TopFade,
  useFocusNav,
} from '@kromatv/ui/kit';
import { BrowseEmpty } from '#tv/features/catalog/browse/browse-empty.component';
import { GenreTile } from '#tv/features/catalog/genre-tile.component';
import { type LibraryGenres, useLibraryGenres } from '#tv/features/catalog/library-genres.hook';
import { FOCUS_REST, UNDER_TOP_NAV } from '#tv/features/catalog/screen-style';
import { useNav } from '#tv/shared/navigation/router';

const CARD_MIN = 320;
const GAP = 12;

function GenreTiles({ genres, showcases }: Readonly<LibraryGenres>) {
  const t = useT();
  return (
    <TopFade>
      <FocusScroll style={s.scroll} contentStyle={s.content} offsetFromStart={FOCUS_REST}>
        <Grid min={CARD_MIN} gap={GAP}>
          {genres.map((genre, index) => (
            <GenreTile
              key={genre.slug}
              genre={genre}
              showcases={showcases}
              artWidth={CARD_MIN}
              icon={genreIcon(genre.slug)}
              meta={t('person.titleCount', { count: genre.count })}
              autoFocus={index === 0}
            />
          ))}
        </Grid>
      </FocusScroll>
    </TopFade>
  );
}

/** Genre picker: every genre in the library, most common first, each opening
 * {@link TvGenreGrid}. Read from the loaded catalogue, with no request. */
export function TvGenres() {
  const t = useT();
  const { genres, showcases } = useLibraryGenres();
  useFocusNav({ onBack: useNav().back });

  return (
    <Box fill bg="bg" overflow="hidden">
      <Box px={64} pt={UNDER_TOP_NAV} pb={16}>
        <Text variant="bannerTv">{t('nav.genres')}</Text>
      </Box>
      {genres.length > 0 ? (
        <GenreTiles genres={genres} showcases={showcases} />
      ) : (
        <BrowseEmpty icon="category" title={t('genres.empty')} />
      )}
    </Box>
  );
}

const s = styles({
  scroll: { flex: true, minH: 0 },
  content: { px: 64, pt: 32, pb: 72, gap: GAP },
});
