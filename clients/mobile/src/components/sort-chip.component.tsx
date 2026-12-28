import { SORT_MODES, type SortMode } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { SORT_ICON } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { MenuChip } from './menu-chip.component';

const SORT_KEYS: Record<SortMode, MessageKey> = {
  added: 'browse.sort.added',
  release: 'browse.sort.release',
  title: 'browse.sort.title',
  rating: 'browse.sort.rating',
};

export interface SortChipProps {
  sort: SortMode;
  onSort: (mode: SortMode) => void;
}

/** The order a grid of titles is in, and the others in its menu. */
export function SortChip({ sort, onSort }: Readonly<SortChipProps>) {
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
