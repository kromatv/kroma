import { Denied, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, PageHeader } from '@kromatv/ui/kit';
import { ImportConsole } from '#admin/features/import/import-console.component';
import { ImportSession } from '#admin/features/import/import-session.component';

function ImportBody() {
  const t = useT();
  return (
    <Box gap={28}>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.importTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.importSub')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <ImportSession>
        <ImportConsole />
      </ImportSession>
    </Box>
  );
}

/** The import in the admin console, for an owner who set KROMA up first: the
 * questions the setup asks, laid out for a page of the console, and the
 * sign-ins earlier imports keep. */
export function ImportScreen() {
  return useCap('settings.manage') ? <ImportBody /> : <Denied />;
}
