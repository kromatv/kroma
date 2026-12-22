import type { TorrentFileView } from '@kromatv/module-acquisition/schemas';
import { Checkbox } from '@kromatv/ui/kit';
import { type ContentsSelection, pickedOf, withFilesSelected } from './contents-files';

interface ContentsCheckboxProps {
  selection: ContentsSelection;
  files: readonly TorrentFileView[];
  label: string;
}

/** Ticks or unticks `files` together, half ticked while only some of them are
 *  taken. */
export function ContentsCheckbox({ selection, files, label }: Readonly<ContentsCheckboxProps>) {
  const picked = pickedOf(selection, files).length;
  return (
    <Checkbox
      checked={picked === files.length}
      indeterminate={picked > 0 && picked < files.length}
      onCheckedChange={(include) =>
        selection.onSelectedChange(withFilesSelected(selection.selected, files, { include }))
      }
      label={label}
    />
  );
}
