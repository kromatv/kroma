import { type GenreCount, genreLabel, SORT_MODES, type SortMode } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import {
  Box,
  Chip,
  genreIcon,
  SORT_ICON,
  styles,
  Text,
  fontSizes as textSizes,
  useStyles,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { spacing, type } from '#mobile/lib/theme';
import { ArtBackdrop } from './art-backdrop.component';
import { ArtFade } from './art-fade.component';
import { FadingRow } from './fading-row.component';
import { MenuChip } from './menu-chip.component';

const SORT_KEYS: Record<SortMode, MessageKey> = {
  added: 'browse.sort.added',
  release: 'browse.sort.release',
  title: 'browse.sort.title',
  rating: 'browse.sort.rating',
};

const ART_LEAD = 150;
const FADE_LEAD = 96;

export interface CatalogueHeaderProps {
  title: string;
  eyebrow: string;
  countText?: string;
  backdrop: string | null;
  sort: SortMode;
  onSort: (mode: SortMode) => void;
  filters?: ReactNode;
  genres: GenreCount[];
  genre: string | null;
  onGenre: (slug: string | null) => void;
  insetRight?: number;
}

function SortChip({ sort, onSort }: Readonly<Pick<CatalogueHeaderProps, 'sort' | 'onSort'>>) {
  const t = useT();

  return (
    <MenuChip
      icon={SORT_ICON[sort]}
      label={t(SORT_KEYS[sort])}
      items={SORT_MODES.map((mode) => ({
        key: mode,
        label: t(SORT_KEYS[mode]),
        active: mode === sort,
        onPress: () => onSort(mode),
      }))}
    />
  );
}

function GenreFilters({
  genres,
  genre,
  onGenre,
}: Readonly<Pick<CatalogueHeaderProps, 'genres' | 'genre' | 'onGenre'>>) {
  const s = useStyles(sDefinition);
  const t = useT();
  if (genres.length < 2) {
    return null;
  }

  return (
    <>
      <Box style={s.divider} />
      <Chip label={t('browse.allGenres')} active={genre === null} onPress={() => onGenre(null)} />
      {genres.map((g) => (
        <Chip
          key={g.slug}
          icon={genreIcon(g.slug)}
          label={genreLabel(t, g.name)}
          active={genre === g.slug}
          onPress={() => onGenre(genre === g.slug ? null : g.slug)}
        />
      ))}
    </>
  );
}

function HeaderHeading({
  eyebrow,
  title,
  countText,
  insetRight = 0,
}: Readonly<Pick<CatalogueHeaderProps, 'eyebrow' | 'title' | 'countText' | 'insetRight'>>) {
  const s = useStyles(sDefinition);
  const gutters = useGutters();
  const strip = { paddingLeft: gutters.left, paddingRight: gutters.right + insetRight };

  return (
    <Box style={[s.heading, strip]}>
      <Text style={s.eyebrow}>{eyebrow}</Text>
      <Text accessibilityRole="header" style={s.title}>
        {title}
      </Text>
      {countText ? <Text style={s.count}>{countText}</Text> : null}
    </Box>
  );
}

/** The catalogue's masthead: the current view's best-rated backdrop fading into
 *  the ground under the heading, its count beneath it, and one sideways strip of
 *  filters under both. `insetRight` keeps room clear for the letter rail. */
export function CatalogueHeader(props: Readonly<CatalogueHeaderProps>) {
  const { title, backdrop, insetRight = 0 } = props;
  const insets = useSafeAreaInsets();
  const gutters = useGutters();
  const lead = backdrop ? ART_LEAD - FADE_LEAD : spacing.sm;

  return (
    <Box style={{ paddingTop: insets.top + lead }}>
      {backdrop ? <ArtBackdrop art={backdrop} seed={title} /> : null}
      <ArtFade lead={backdrop ? FADE_LEAD : 0}>
        <HeaderHeading {...props} />
        <FadingRow start={gutters.left} end={gutters.right + insetRight}>
          <SortChip sort={props.sort} onSort={props.onSort} />
          {props.filters}
          <GenreFilters genres={props.genres} genre={props.genre} onGenre={props.onGenre} />
        </FadingRow>
      </ArtFade>
    </Box>
  );
}

const sDefinition = styles({
  heading: { gap: 4, pb: spacing.md },
  eyebrow: { ...type.small, color: 'accentText', textTransform: 'uppercase', letterSpacing: 1.2 },
  title: { ...type.display, fontSize: textSizes.pageTitle },
  count: { ...type.caption, color: 'textMuted', fontVariant: ['tabular-nums'] },
  divider: { w: 1, h: 20, bg: 'border', mx: 2 },
});
