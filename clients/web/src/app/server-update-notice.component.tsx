import { hasPermission } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { IconButton, Sidebar } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '#web/shared/lib/providers/auth';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** Reads cached server discovery; this never starts a check or an install.
 * The Updates page requires settings.manage, so only those admins see it.
 * Use the same query as Admin to share refreshes and immediate post-update state.
 */
function useServerUpdateNotice() {
  const { user, client } = useAuth();
  const allowed = !!user && hasPermission(user, 'settings.manage');
  const { data } = useQuery({
    queryKey: ['admin', 'updates'],
    queryFn: () => client.admin.updates(),
    enabled: allowed,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  if (!allowed || !data) {
    return null;
  }
  const operation = data.operation;
  if (operation && !['complete', 'failed', 'deferred'].includes(operation.phase)) {
    return { version: operation.target.version, updating: true };
  }
  if (!data.available || !data.latest) {
    return null;
  }
  return { version: data.latest.version, updating: false };
}

/** A quiet, actionable row in the catalogue's sidebar, outside the console. */
export function ServerUpdateNotice() {
  const t = useT();
  const notice = useServerUpdateNotice();
  if (!notice) {
    return null;
  }
  return (
    <Sidebar.Item icon={notice.updating ? 'refresh' : 'download'} asChild>
      <RouteLink to="/admin/updates">
        <Sidebar.Label>
          {t(notice.updating ? 'nav.updateInProgress' : 'nav.updateAvailable')}
        </Sidebar.Label>
        <Sidebar.Trailing>
          {t(notice.updating ? 'nav.updateProgress' : 'nav.updateReview')}
        </Sidebar.Trailing>
      </RouteLink>
    </Sidebar.Item>
  );
}

/** The equivalent visible cue on phones, without opening the navigation drawer. */
export function ServerUpdateIndicator() {
  const t = useT();
  const notice = useServerUpdateNotice();
  if (!notice) {
    return null;
  }
  const label = notice.updating
    ? t('nav.serverUpdating')
    : t('admin.updateAvailable', { version: notice.version });
  return (
    <span title={label}>
      <IconButton
        variant="ghost"
        active
        diameter={40}
        radius="md"
        icon={notice.updating ? 'refresh' : 'download'}
        glyph={20}
        label={label}
        role="link"
        asChild
      >
        <RouteLink to="/admin/updates" />
      </IconButton>
    </span>
  );
}
