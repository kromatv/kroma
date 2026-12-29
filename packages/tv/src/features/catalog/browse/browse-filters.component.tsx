import {
  collectGenres,
  type LanguageFilterControl,
  type LibraryFilterControl,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Chip, Divider, Rail } from '@kromatv/ui/kit';
import { memo, useMemo } from 'react';
import {
  type FilterChoice,
  sortChoices,
  type SortPick,
} from '#tv/features/catalog/browse/filter-chips';
import { GenreChip, type GenreChipProps } from '#tv/features/catalog/browse/genre-chip.component';
import { LanguageChip } from '#tv/features/catalog/browse/language-chip.component';
import { LibraryChip } from '#tv/features/catalog/browse/library-chip.component';

export interface BrowseFiltersProps extends SortPick, Omit<GenreChipProps, 'genres'> {
  library: LibraryFilterControl;
  languages: readonly LanguageFilterControl[];
}

function FilterChip({ choice }: Readonly<{ choice: FilterChoice }>) {
  const { icon, label, active, onPress } = choice;
  return (
    <Chip
      size="tv"
      variant="subtle"
      focusScale={1.06}
      active={active}
      pressed={active}
      icon={icon}
      label={label}
      onPress={onPress}
    />
  );
}

function FilterDivider() {
  return (
    <Box mx={4}>
      <Divider vertical thickness={1} color="borderStrong" />
    </Box>
  );
}

function BrowseFiltersImpl(props: Readonly<BrowseFiltersProps>) {
  const { library, languages, sort, onSort, ...picked } = props;
  const t = useT();
  const genres = useMemo(() => collectGenres(picked.titles), [picked.titles]);
  const several = library.shelves.length > 0;
  return (
    <Box z={1}>
      <Rail.Root gap={8} inset={64} grow={false}>
        {several ? <LibraryChip key="libraries" {...library} /> : null}
        {genres.length > 0 ? <GenreChip key="genres" {...picked} genres={genres} /> : null}
        {several || genres.length > 0 ? <FilterDivider key="orders" /> : null}
        {sortChoices(t, { sort, onSort }).map((choice) => (
          <FilterChip key={choice.id} choice={choice} />
        ))}
        {languages.length > 0 ? <FilterDivider key="languages" /> : null}
        {languages.map((chip) => (
          <LanguageChip key={chip.stream} {...chip} />
        ))}
      </Rail.Root>
    </Box>
  );
}

/** The strip over a browse grid: its libraries, its genres, its orders, then its
 * languages, each chip one stop of the remote. Memoised, because the screen draws again on
 * every move of the focus. */
export const BrowseFilters = memo(BrowseFiltersImpl);
