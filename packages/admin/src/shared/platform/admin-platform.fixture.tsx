import { type ReactNode, useMemo } from 'react';
import { AdminPlatformContext, useAdminPlatform } from '#admin/shared/platform/admin-platform';

/** Its children under the services of the stage around it, in a shell that
 *  draws the way back of a page under another in its own bar, as the app does. */
export function BarDrawsBack({ children }: Readonly<{ children: ReactNode }>) {
  const stage = useAdminPlatform();
  const platform = useMemo(() => ({ ...stage, drawsBack: true }), [stage]);
  return <AdminPlatformContext value={platform}>{children}</AdminPlatformContext>;
}
