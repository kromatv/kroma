import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Button, EmptyState, type IconName, PageHeader } from '@kromatv/ui/kit';
import { AdminLink, type AdminTarget } from '#admin/admin-platform';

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
      <EmptyState.Root layout="fill" icon={icon}>
        <EmptyState.Title>{t(message)}</EmptyState.Title>
        <EmptyState.Actions>
          <AdminLink {...back}>
            <Button variant="glass" size="sm" icon="chevron-left" label={t(backLabel)} />
          </AdminLink>
        </EmptyState.Actions>
      </EmptyState.Root>
    </>
  );
}
