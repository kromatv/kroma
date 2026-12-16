import { hasPermission } from '@kromatv/client/accounts';
import type { RequestKind } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import type { IconName } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useAuth } from '#web/shared/lib/providers/auth';

interface Follow {
  icon: IconName;
  label: string;
  open: () => void;
}

/** Following a title for someone who manages the library: whether it is
 *  followed, and what opens its page in Monitoring. Null for anyone else, and
 *  until the server has answered. */
export function useFollow(kind: RequestKind, tmdbId: number | null): Follow | null {
  const t = useT();
  const navigate = useNavigate();
  const { user, client } = useAuth();
  const canMonitor = !!user && hasPermission(user, 'library.manage');
  const { data: followed } = useQuery({
    queryKey: ['monitoring', kind, tmdbId, 'followed'],
    queryFn: () =>
      client.monitoring
        .get(kind, tmdbId ?? 0)
        .then(() => true)
        .catch(() => false),
    enabled: canMonitor && tmdbId !== null,
    staleTime: 30_000,
  });
  if (!canMonitor || tmdbId === null || followed === undefined) {
    return null;
  }
  return {
    icon: followed ? 'check' : 'radar',
    label: followed ? t('monitoring.action') : t('monitoring.follow'),
    open: () =>
      void navigate({
        to: '/admin/monitoring/$kind/$tmdbId',
        params: { kind, tmdbId: String(tmdbId) },
      }),
  };
}
