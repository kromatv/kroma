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
  EmptyState,
  FocusScroll,
  Grid,
  genreIcon,
  styles,
  Text,
  tintGradient,
  TopFade,
  useFocusNav,
  useStyles,
} from '@kromatv/ui/kit';
import { useCallback, useMemo } from 'react';
import { useConnection } from '#tv/shared/providers/connection';
import { useClient, useNav } from '#tv/shared/navigation/router';
import { TITLE, UNDER_TOP_NAV } from '#tv/features/catalog/screen-style';

/** Genre picker: every genre in the library, most common first. Selecting one
 * drills into {@link TvGenreGrid}. Derives the list from the already-loaded
 * catalogue: no extra request, like {@link TvPerson}. */
export function TvGenres() {
  const s = useStyles(sDefinition);

  const { movies, shows } = useConnection();
  const client = useClient();
  const t = useT();
  const nav = useNav();
  useFocusNav({ onBack: nav.back });

  const catalogue = useMemo(() => [...movies, ...shows], [movies, shows]);
  const genres = useMemo(() => collectGenres(catalogue), [catalogue]);
  const showcases = useMemo(() => genreShowcases(catalogue), [catalogue]);
  const openGenre = useCallback((slug: string) => nav.go('genre', { slug }), [nav]);

  return (
    <Box fill bg="bg" overflow="hidden">
      <Box px={64} pt={UNDER_TOP_NAV} pb={16}>
        <Text variant="hero" style={TITLE}>
          {t('nav.genres')}
        </Text>
      </Box>

      {genres.length ? (
        <TopFade>
          <FocusScroll style={s.scroll} contentStyle={s.content} offsetFromStart={120}>
            <Grid min={CARD_MIN} gap={GAP}>
              {genres.map((g, index) => {
                const pick = showcases.get(g.slug);
                return (
                  <GenreCard
                    autoFocus={index === 0}
                    key={g.slug}
                    genre={g}
                    count={t('person.titleCount', { count: g.count })}
                    backdrop={pick ? client.media.artwork.backdropFor(pick, CARD_MIN) : null}
                    onSelect={openGenre}
                  />
                );
              })}
            </Grid>
          </FocusScroll>
        </TopFade>
      ) : (
        <Box flex px={64}>
          <EmptyState.Root size="tv" layout="fill" icon="category">
            <EmptyState.Title>{t('genres.empty')}</EmptyState.Title>
          </EmptyState.Root>
        </Box>
      )}
    </Box>
  );
}

function GenreCard({
  genre,
  count,
  backdrop,
  onSelect,
  autoFocus,
}: Readonly<{
  genre: GenreCount;
  count: string;
  backdrop: string | null;
  onSelect: (slug: string) => void;
  autoFocus?: boolean;
}>) {
  const t = useT();
  return (
    <CategoryTile
      label={genreLabel(t, genre.name)}
      icon={genreIcon(genre.slug)}
      meta={count}
      art={backdrop}
      background={tintGradient(genreColors(genre.slug))}
      wash={genreTint(genre.slug)}
      accent={genreAccent(genre.slug)}
      onPress={() => onSelect(genre.slug)}
      autoFocus={autoFocus}
    />
  );
}

// The design's card at 1920 (5 across the content width), as the narrowest one
// rather than a count: a wider window earns a sixth column instead of stretching
// five, a narrower one drops to four instead of running off the edge.
const CARD_MIN = 320;

// One number for both directions: the lines' own gap and the gap BETWEEN them
// are the same seam.
const GAP = 12;

const sDefinition = styles({
  scroll: { flex: true, minH: 0 },
  // Padding belongs on the content, not the scroller box: on the box it would
  // pad the viewport and clip the last row instead of the list.
  content: { px: 64, pt: 32, pb: 72, gap: GAP },
});
