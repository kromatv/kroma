import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { type IconName, ListRow } from '@kromatv/ui/kit';

/** An empty block of a page that holds several: one line in the card its rows
 *  would fill, where `EmptyNote` would leave a hole between two blocks. */
export function EmptyLine({ icon, title }: Readonly<{ icon: IconName; title: MessageKey }>) {
  const t = useT();
  return (
    <ListRow.Group>
      <ListRow.Root icon={icon}>
        <ListRow.Label>{t(title)}</ListRow.Label>
      </ListRow.Root>
    </ListRow.Group>
  );
}
