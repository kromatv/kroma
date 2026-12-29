import {
  ANY_LIBRARY,
  LIBRARY_FILTER_ICON,
  type LibraryFilterControl,
  libraryChoices,
  pickedShelf,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Chip, Select } from '@kromatv/ui/kit';
import { useState } from 'react';

/** A browse filter on the library a title is in: a chip that names the pick and
 * opens the libraries the section comes from, with how many titles each holds. */
export function LibraryChip({ shelves, value, onValueChange }: Readonly<LibraryFilterControl>) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Select.Root
      open={open}
      onOpenChange={setOpen}
      presentation="dialog"
      label={t('browse.library')}
      value={value ?? ANY_LIBRARY}
      onValueChange={(id) => onValueChange(pickedShelf(shelves, id)?.id)}
    >
      <Chip
        size="tv"
        variant="subtle"
        focusScale={1.06}
        active={value !== undefined}
        expanded={open}
        icon={LIBRARY_FILTER_ICON}
        label={pickedShelf(shelves, value)?.name ?? t('browse.library')}
        onPress={() => setOpen(true)}
      />
      <Select.Item value={ANY_LIBRARY} label={t('browse.allLibraries')} />
      {libraryChoices(shelves).map((choice) => (
        <Select.Item key={choice.value} icon={LIBRARY_FILTER_ICON} {...choice} />
      ))}
    </Select.Root>
  );
}
