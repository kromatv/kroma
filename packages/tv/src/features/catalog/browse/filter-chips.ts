import { SORT_MODES, type SortMode } from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import { type IconName, SORT_ICON } from '@kromatv/ui/kit';

const SORT_LABEL: Record<SortMode, MessageKey> = {
  added: 'browse.sort.added',
  release: 'browse.sort.release',
  title: 'browse.sort.title',
  rating: 'browse.sort.rating',
};

/** One choice of the filters over a browse grid. */
export interface FilterChoice {
  id: string;
  icon: IconName;
  label: string;
  active: boolean;
  onPress: () => void;
}

export interface SortPick {
  sort: SortMode;
  onSort: (mode: SortMode) => void;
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
