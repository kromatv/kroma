import { type GenreCount, genreLabel, SORT_MODES, type SortMode } from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import { genreIcon, type IconName, SORT_ICON } from '@kromatv/ui/kit';

const SORT_LABEL: Record<SortMode, MessageKey> = {
  added: 'browse.sort.added',
  release: 'browse.sort.release',
  title: 'browse.sort.title',
  rating: 'browse.sort.rating',
};

/** One choice of the filters over a browse grid. */
export interface FilterChoice {
  id: string;
  icon: IconName | undefined;
  label: string;
  active: boolean;
  count?: number;
  onPress: () => void;
}

export interface SortPick {
  sort: SortMode;
  onSort: (mode: SortMode) => void;
}

export interface GenrePick {
  genres: readonly GenreCount[];
  genre: string | undefined;
  onGenre: (slug: string | undefined) => void;
}

/** The orders a section can be read in. */
export function sortChoices(t: Translate, { sort, onSort }: SortPick): FilterChoice[] {
  return SORT_MODES.map((mode) => ({
    id: mode,
    icon: SORT_ICON[mode],
    label: t(SORT_LABEL[mode]),
    active: mode === sort,
    onPress: () => onSort(mode),
  }));
}

/** Every genre of a section with how many titles it holds, after the choice of
 * all of them. Pressing the genre already picked clears it. None where the
 * section names no genre. */
export function genreChoices(t: Translate, { genres, genre, onGenre }: GenrePick): FilterChoice[] {
  if (genres.length === 0) {
    return [];
  }
  const all: FilterChoice = {
    id: 'all',
    icon: 'layout-grid',
    label: t('browse.allGenres'),
    active: !genre,
    onPress: () => onGenre(undefined),
  };
  const each = genres.map(({ slug, name, count }) => ({
    id: slug,
    icon: genreIcon(slug),
    label: genreLabel(t, name),
    count,
    active: slug === genre,
    onPress: () => onGenre(slug === genre ? undefined : slug),
  }));
  return [all, ...each];
}
