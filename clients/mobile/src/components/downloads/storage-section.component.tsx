import { ListRow, Section } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { AheadLine } from './ahead-line.component';
import { useDisk } from './disk.hook';
import { StorageMeter } from './storage-meter.component';

/** What the downloads take of the phone, and how much of it they may take by
 *  themselves. */
export function StorageSection() {
  const t = useT();
  const disk = useDisk();

  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('offline.storage')}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        {disk ? <StorageMeter disk={disk} /> : null}
        <AheadLine />
      </ListRow.Group>
    </Section.Root>
  );
}
