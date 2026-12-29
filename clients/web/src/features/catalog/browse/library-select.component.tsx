import {
  ANY_LIBRARY,
  LIBRARY_FILTER_ICON,
  type LibraryFilterControl,
  libraryChoices,
  pickedShelf,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Select, styles } from '@kromatv/ui/kit';
import { CompactTrigger } from '#web/shared/ui/select/compact-trigger.component';

const s = styles({
  trigger: { shrink: 0, minW: 150 },
});

/** A browse filter on the library a title is in, listing the ones the catalogue
 * comes from with how many titles each holds. Draws nothing when one library
 * holds them all. */
export function LibrarySelect({ shelves, value, onValueChange }: Readonly<LibraryFilterControl>) {
  const t = useT();
  if (shelves.length === 0) {
    return null;
  }
  const label = t('browse.library');
  return (
    <Select.Root
      label={label}
      placeholder={label}
      value={value ?? ''}
      onValueChange={(id) => onValueChange(pickedShelf(shelves, id)?.id)}
    >
      <CompactTrigger icon={LIBRARY_FILTER_ICON} active={value !== undefined} style={s.trigger} />
      <Select.Item value={ANY_LIBRARY} label={t('browse.allLibraries')} />
      {libraryChoices(shelves).map((choice) => (
        <Select.Item key={choice.value} icon={LIBRARY_FILTER_ICON} {...choice} />
      ))}
    </Select.Root>
  );
}
