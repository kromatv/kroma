import { hasPermission } from '@kromatv/client/accounts';
import type { RequestKind } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import type { IconName } from '@kromatv/ui/kit';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useAuth } from '#web/shared/lib/providers/auth';

interface Follow {
  icon: IconName;
  label: string;
  open: () => void;
}

function useFollowed(kind: RequestKind, tmdbId: number | null): boolean | undefined {
  const { user, client } = useAuth();
  const canMonitor = user !== null && hasPermission(user, 'library.manage');
  const { data } = useQuery({
    queryKey: ['monitoring', kind, tmdbId, 'followed'],
    queryFn:
      canMonitor && tmdbId !== null
        ? () =>
            client.monitoring
              .get(kind, tmdbId)
              .then(() => true)
              .catch(() => false)
        : skipToken,
    staleTime: 30_000,
  });
  return canMonitor ? data : undefined;
}

/** Following a title for someone who manages the library: whether it is
 *  followed, and what opens its page in Monitoring. Null for anyone else, and
 *  until the server has answered. */
export function useFollow(kind: RequestKind, tmdbId: number | null): Follow | null {
  const t = useT();
  const navigate = useNavigate();
  const followed = useFollowed(kind, tmdbId);
  if (followed === undefined) {
    return null;
  }
  const params = { kind, tmdbId: String(tmdbId) };
  return {
    icon: followed ? 'check' : 'radar',
    label: followed ? t('monitoring.action') : t('monitoring.follow'),
    open: () => void navigate({ to: '/admin/monitoring/$kind/$tmdbId', params }),
  };
}
