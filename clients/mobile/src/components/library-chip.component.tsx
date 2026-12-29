import {
  ANY_LIBRARY,
  LIBRARY_FILTER_ICON,
  type LibraryFilterControl,
  libraryChoices,
  pickedShelf,
} from '@kromatv/core';
import { useT } from '#mobile/lib/i18n';
import { MenuChip } from './menu-chip.component';

/** A catalogue filter on the library a title is in: a chip that names the pick
 * and opens the libraries the tab's titles come from, with how many each holds. */
export function LibraryChip({ shelves, value, onValueChange }: Readonly<LibraryFilterControl>) {
  const t = useT();
  return (
    <MenuChip
      icon={LIBRARY_FILTER_ICON}
      active={value !== undefined}
      label={pickedShelf(shelves, value)?.name ?? t('browse.library')}
      items={[
        {
          key: ANY_LIBRARY,
          label: t('browse.allLibraries'),
          active: value === undefined,
          onPress: () => onValueChange(undefined),
        },
        ...libraryChoices(shelves).map((choice) => ({
          key: choice.value,
          label: choice.label,
          detail: choice.note,
          active: choice.value === value,
          onPress: () => onValueChange(choice.value),
        })),
      ]}
    />
  );
}
