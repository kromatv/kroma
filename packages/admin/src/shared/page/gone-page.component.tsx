import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Button, type IconName, PageHeader } from '@kromatv/ui/kit';
import { AdminLink, type AdminTarget } from '#admin/shared/platform/admin-platform';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

interface GonePageProps {
  title: MessageKey;
  icon: IconName;
  message: MessageKey;
  back: AdminTarget;
  backLabel: MessageKey;
}

/** A console page whose subject no longer exists: the page's `title`, then
 *  `message` and a button back to `back`. */
export function GonePage({ title, icon, message, back, backLabel }: Readonly<GonePageProps>) {
  const t = useT();
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t(title)}</PageHeader.Title>
      </PageHeader.Root>
      <EmptyNote size="md" layout="fill" icon={icon} title={message}>
        <AdminLink {...back}>
          <Button variant="glass" size="sm" icon="chevron-left" label={t(backLabel)} />
        </AdminLink>
      </EmptyNote>
    </>
  );
}
