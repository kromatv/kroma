import type { LanguageFilterControl } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Chip, Divider, Rail } from '@kromatv/ui/kit';
import { memo } from 'react';
import {
  type FilterChoice,
  genreChoices,
  type GenrePick,
  sortChoices,
  type SortPick,
} from '#tv/features/catalog/browse/filter-chips';
import { LanguageChip } from '#tv/features/catalog/browse/language-chip.component';

export interface BrowseFiltersProps extends SortPick, GenrePick {
  languages: readonly LanguageFilterControl[];
}

function FilterChip({ choice }: Readonly<{ choice: FilterChoice }>) {
  const { icon, label, count, active, onPress } = choice;
  return (
    <Chip
      size="tv"
      variant="subtle"
      focusScale={1.06}
      active={active}
      pressed={active}
      icon={icon}
      count={count}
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

function BrowseFiltersImpl({ languages, ...picks }: Readonly<BrowseFiltersProps>) {
  const t = useT();
  const genres = genreChoices(t, picks);
  return (
    <Box z={1}>
      <Rail.Root gap={8} inset={64} grow={false}>
        {sortChoices(t, picks).map((choice) => (
          <FilterChip key={choice.id} choice={choice} />
        ))}
        {languages.length > 0 ? <FilterDivider key="languages" /> : null}
        {languages.map((chip) => (
          <LanguageChip key={chip.stream} {...chip} />
        ))}
        {genres.length > 0 ? <FilterDivider key="genres" /> : null}
        {genres.map((choice) => (
          <FilterChip key={choice.id} choice={choice} />
        ))}
      </Rail.Root>
    </Box>
  );
}

/** The strip over a browse grid: its orders, its languages, then its genres,
 * each chip one stop of the remote. Memoised, because the screen draws again on
 * every move of the focus. */
export const BrowseFilters = memo(BrowseFiltersImpl);
