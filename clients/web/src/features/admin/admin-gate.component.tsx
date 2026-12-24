import { useT } from '@kromatv/ui';
import { Box, classes, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { isAnyAdmin } from '@kromatv/module-sdk';
import { AdminLayout } from '#web/features/admin/shell.component';
import { useRequireAuth } from '#web/shared/lib/navigation/require-auth.hook';
import { useAuth } from '#web/shared/lib/providers/auth';
import { page } from '#web/shared/ui';

function NoAccess() {
  const s = useStyles(page);
  const t = useT();
  return (
    <main className={classes(s.screen)}>
      <Box flex center px={24}>
        <Text variant="body" color="textMuted">
          {t('admin.noAdminAccess')}
        </Text>
      </Box>
    </main>
  );
}

/** The console around its pages, for an account that manages anything at all: a
 * page gates its own writes further. A signed-out visitor is sent to sign in. */
export function AdminGate({ children }: Readonly<{ children: ReactNode }>) {
  const { user } = useAuth();
  const { ready } = useRequireAuth();
  if (!ready || !user) {
    return null;
  }
  return isAnyAdmin(user) ? <AdminLayout>{children}</AdminLayout> : <NoAccess />;
}
