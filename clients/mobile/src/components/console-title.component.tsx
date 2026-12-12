import { useAdmin } from '@kromatv/admin';
import { PageHeader } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';

/** The console's name, over the name of the server it runs. */
export function ConsoleTitle() {
  const t = useT();
  const name = useAdmin().serverInfo?.name;
  return (
    <PageHeader.Root>
      <PageHeader.Title>{t('nav.server')}</PageHeader.Title>
      {name ? <PageHeader.Subtitle>{name}</PageHeader.Subtitle> : null}
    </PageHeader.Root>
  );
}
