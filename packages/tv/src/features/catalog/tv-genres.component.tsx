import {
  collectGenres,
  type GenreCount,
  genreAccent,
  genreColors,
  genreLabel,
  genreShowcases,
  genreTint,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  CategoryTile,
  FocusScroll,
  genreIcon,
  Grid,
  styles,
  Text,
  tintGradient,
  TopFade,
  useFocusNav,
  useStyles,
} from '@kromatv/ui/kit';
import { type ComponentProps, useMemo } from 'react';
import { BrowseEmpty } from '#tv/features/catalog/browse/browse-empty.component';
import { TITLE, UNDER_TOP_NAV } from '#tv/features/catalog/screen-style';
import { useClient, useNav } from '#tv/shared/navigation/router';
import { useConnection } from '#tv/shared/providers/connection';

const CARD_MIN = 320;
const GAP = 12;

type GenreTileProps = Pick<ComponentProps<typeof CategoryTile>, 'art' | 'autoFocus' | 'onPress'> & {
  genre: GenreCount;
};

function GenreTile({ genre: { slug, name, count }, ...tile }: Readonly<GenreTileProps>) {
  const t = useT();
  return (
    <CategoryTile
      {...tile}
      label={genreLabel(t, name)}
      icon={genreIcon(slug)}
      meta={t('person.titleCount', { count })}
      background={tintGradient(genreColors(slug))}
      wash={genreTint(slug)}
      accent={genreAccent(slug)}
    />
  );
}

function useLibraryGenres() {
  const { movies, shows } = useConnection();
  return useMemo(() => {
    const titles = [...movies, ...shows];
    return { genres: collectGenres(titles), showcases: genreShowcases(titles) };
  }, [movies, shows]);
}

function GenreTiles({ genres, showcases }: Readonly<ReturnType<typeof useLibraryGenres>>) {
  const s = useStyles(sDefinition);
  const { artwork } = useClient().media;
  const { go } = useNav();
  return (
    <TopFade>
      <FocusScroll style={s.scroll} contentStyle={s.content} offsetFromStart={120}>
        <Grid min={CARD_MIN} gap={GAP}>
          {genres.map((genre, index) => {
            const showcase = showcases.get(genre.slug);
            return (
              <GenreTile
                key={genre.slug}
                genre={genre}
                autoFocus={index === 0}
                art={showcase ? artwork.backdropFor(showcase, CARD_MIN) : null}
                onPress={() => go('genre', { slug: genre.slug })}
              />
            );
          })}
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
        <Text variant="hero" style={TITLE}>
          {t('nav.genres')}
        </Text>
      </Box>
      {genres.length > 0 ? (
        <GenreTiles genres={genres} showcases={showcases} />
      ) : (
        <BrowseEmpty icon="category" title={t('genres.empty')} />
      )}
    </Box>
  );
}

const sDefinition = styles({
  scroll: { flex: true, minH: 0 },
  content: { px: 64, pt: 32, pb: 72, gap: GAP },
});
