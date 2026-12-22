import type { SubjectId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { CONTROL, IconButton, Tooltip, useEntryDefaults } from '@kromatv/ui/kit';
import { useMyList } from '#web/shared/lib/providers/mylist';

/** Puts the title `id` on the viewer's list, or takes it off. */
export function ListButton({ id }: Readonly<{ id: SubjectId }>) {
  const t = useT();
  const entryDefaults = useEntryDefaults();
  const { inList, toggle } = useMyList();
  const listed = inList(id);
  const label = t(listed ? 'content.removeFromList' : 'content.addToList');
  return (
    <Tooltip label={label}>
      <IconButton
        diameter={CONTROL[entryDefaults.size].height}
        glyph={20}
        active={listed}
        pressed={listed}
        icon={listed ? 'bookmark-filled' : 'bookmark'}
        label={label}
        onPress={() => toggle(id)}
      />
    </Tooltip>
  );
}
