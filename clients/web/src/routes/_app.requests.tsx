import { AdminPlatformContext } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { useWebAdminPlatform } from '#web/features/admin/use-web-admin-platform.hook';
import { myRequestsAhead } from '#web/features/requests/pages-ahead';
import { RequestsHubPage } from '#web/features/requests/requests-hub.component';
import { AccountModuleHost } from '#web/modules/account-module-host.component';

const Search = z.object({
  tab: z.enum(['mine', 'upcoming', 'missing']).optional().catch(undefined),
});

export const Route = createFileRoute('/_app/requests')({
  validateSearch: (raw: Record<string, unknown>) => Search.parse(raw),
  loader: ({ context }) => myRequestsAhead(context.runtime),
  component: RequestsPage,
});

function RequestsPage() {
  const { tab = 'mine' } = Route.useSearch();
  const navigate = Route.useNavigate();
  const platform = useWebAdminPlatform();
  return (
    <AccountModuleHost>
      <AdminPlatformContext value={platform}>
        <RequestsHubPage
          tab={tab}
          onTab={(next) =>
            navigate({ search: { tab: next === 'mine' ? undefined : next }, replace: true })
          }
        />
      </AdminPlatformContext>
    </AccountModuleHost>
  );
}
