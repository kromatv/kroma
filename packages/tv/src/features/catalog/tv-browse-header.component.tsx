import {
  formatRuntime,
  type GenreCount,
  genreLabel,
  genreLabels,
  qualityBadge,
  qualityBadgeForVideo,
  SORT_MODES,
  type SortMode,
} from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Chip,
  Divider,
  genreIcon,
  qualityTone,
  Rail,
  SORT_ICON,
  styles,
  Text,
  fontSizes as textSizes,
  useStyles,
} from '@kromatv/ui/kit';
import { memo } from 'react';
import type { CatalogEntry } from '#tv/features/catalog/home/ambient-backdrop.component';
import { LanguageChip, type LanguageChipProps } from '#tv/features/catalog/language-chip.component';
import { UNDER_TOP_NAV } from '#tv/features/catalog/screen-style';

const SORT_LABEL_KEY: Record<SortMode, MessageKey> = {
  added: 'browse.sort.added',
  release: 'browse.sort.release',
  title: 'browse.sort.title',
  rating: 'browse.sort.rating',
};

function entryLine(t: Translate, e: CatalogEntry, seasons: string | null): string {
  const mid = e.kind === 'movie' ? formatRuntime(t, e.item.durationMs) : seasons;
  const genres = genreLabels(t, e.item.metadata).slice(0, 2);
  return [e.item.year ? String(e.item.year) : null, mid, ...genres].filter(Boolean).join(' · ');
}

function entryBadge(e: CatalogEntry): string | null {
  return e.kind === 'movie' ? qualityBadge(e.item) : qualityBadgeForVideo(e.item.video);
}

const HEADER_HEIGHT = UNDER_TOP_NAV + 112;

const sDefinition = styles({
  echoWidth: { maxW: 960 },
  // The design's clamp(30px, 4.8vh, 46px), resolved: on the fixed 1920x1080
  // stage a viewport unit would mean something different on each of the four
  // targets.
  echoTitle: {
    fontSize: textSizes.browseTitle,
    lineHeight: 48,
    fontWeight: '700',
    letterSpacing: -0.92,
  },
});

/** Fixed height, so the grid never reflows as the focus echo swaps titles. */
export function BrowseHeader({
  label,
  count,
  hasItems,
  focused,
}: Readonly<{
  label: string;
  count: number;
  hasItems: boolean;
  focused: CatalogEntry | null;
}>) {
  return (
    // `zIndex`: the poster grid is a LATER sibling and its clip box bleeds
    // FOCUS_BLEED (32px) past its bounds to clear a focused tile's ring
    // (organisms/virtual/clip.ts), which would otherwise paint over this chrome.
    <Box h={HEADER_HEIGHT} shrink={0} px={64} pt={UNDER_TOP_NAV} z={1}>
      <Text variant="overlineTv" color="accentText">
        {label}
        {hasItems ? <Text variant="overlineTv" color="textDim">{` · ${count}`}</Text> : null}
      </Text>
      {focused ? <FocusEcho entry={focused} /> : null}
    </Box>
  );
}

function FocusEcho({ entry }: Readonly<{ entry: CatalogEntry }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const rating = entry.item.metadata?.rating;
  const badge = entryBadge(entry);
  const seasons =
    entry.kind === 'show' ? t('content.seasonCount', { count: entry.item.seasonCount }) : null;
  return (
    <Box mt={8} gap={6}>
      <Text variant="hero" style={[s.echoTitle, s.echoWidth]} lines={1}>
        {entry.item.title}
      </Text>
      <Box row align="center" gap={10}>
        {rating ? (
          <Text variant="strongTv" color="accentText">
            {`${rating.toFixed(1)}★`}
          </Text>
        ) : null}
        <Text variant="labelTv" color="textMuted">
          {entryLine(t, entry, seasons)}
        </Text>
        {badge ? <Badge tone={qualityTone(badge)}>{badge}</Badge> : null}
      </Box>
    </Box>
  );
}

const BrowseFiltersImpl = function BrowseFilters({
  sort,
  onSort,
  genres,
  genre,
  onGenre,
  languages,
}: Readonly<{
  sort: SortMode;
  onSort: (mode: SortMode) => void;
  genres: GenreCount[];
  genre: string | undefined;
  onGenre: (slug: string | undefined) => void;
  languages: readonly LanguageChipProps[];
}>) {
  const t = useT();
  // A <Rail.Root> rather than a ScrollView: it scrolls to FOLLOW focus. The children
  // must stay a FLAT list - a fragment reaches the rail as ONE tile and swallows
  // the genre chips into a single navigator node.
  return (
    // `grow={false}`: a growing rail showed only this strip's first eight chips.
    <Box z={1}>
      <Rail.Root gap={8} inset={64} grow={false}>
        {SORT_MODES.map((mode) => (
          <Chip
            key={mode}
            variant="subtle"
            focusScale={1.06}
            active={mode === sort}
            pressed={mode === sort}
            icon={SORT_ICON[mode]}
            label={t(SORT_LABEL_KEY[mode])}
            onPress={() => onSort(mode)}
          />
        ))}
        {languages.length > 0 ? (
          <Box key="languages-divider" mx={4}>
            <Divider vertical thickness={1} color="borderStrong" />
          </Box>
        ) : null}
        {languages.map((chip) => (
          <LanguageChip key={chip.stream} {...chip} />
        ))}
        {genres.length > 0 ? (
          <Box key="divider" mx={4}>
            <Divider vertical thickness={1} color="borderStrong" />
          </Box>
        ) : null}
        {genres.length > 0 ? (
          <Chip
            key="all"
            variant="subtle"
            focusScale={1.06}
            active={!genre}
            pressed={!genre}
            icon="layout-grid"
            label={t('browse.allGenres')}
            onPress={() => onGenre(undefined)}
          />
        ) : null}
        {genres.length > 0
          ? genres.map((g) => (
              <Chip
                key={g.slug}
                variant="subtle"
                focusScale={1.06}
                active={g.slug === genre}
                pressed={g.slug === genre}
                icon={genreIcon(g.slug)}
                // What the web puts in its genre dropdown. There is no dropdown
                // here, the rail IS the control, so the count rides the chip:
                // it is what says whether a genre is worth walking into.
                count={g.count}
                label={genreLabel(t, g.name)}
                // Pressing the genre you are already in clears it, rather than
                // making you walk back to "all" past everything between.
                onPress={() => onGenre(g.slug === genre ? undefined : g.slug)}
              />
            ))
          : null}
      </Rail.Root>
    </Box>
  );
};

// Memoised: the browse screen re-renders on every focus move (so, with a
// pointer, on every hover), and this strip depends on none of that.
export const BrowseFilters = memo(BrowseFiltersImpl);
