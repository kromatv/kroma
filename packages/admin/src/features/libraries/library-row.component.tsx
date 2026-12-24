import type { AdminLibrary } from '@kromatv/client/library';
import { useFormat, useT } from '@kromatv/ui';
import { ListRow } from '@kromatv/ui/kit';
import { libraryKind } from '#admin/features/libraries/library-kind';

interface LibraryRowProps {
  lib: AdminLibrary;
  onPress: () => void;
}

/** One library on a phone: its name, what it holds and its size. A press
 *  opens its folders, its last scan and the button that starts another. */
export function LibraryRow({ lib, onPress }: Readonly<LibraryRowProps>) {
  const t = useT();
  const fmt = useFormat();
  const { icon, label } = libraryKind(lib);
  const held = [
    t(label),
    t('admin.itemsCount', { count: lib.itemCount }),
    fmt.bytes(lib.sizeBytes),
  ];
  return (
    <ListRow.Root icon={icon} onPress={onPress}>
      <ListRow.Label>{lib.name}</ListRow.Label>
      <ListRow.Hint>{held.join(' · ')}</ListRow.Hint>
    </ListRow.Root>
  );
}
