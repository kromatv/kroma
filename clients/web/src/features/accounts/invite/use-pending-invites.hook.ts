import { useQuery } from '@tanstack/react-query';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The invitations nobody has redeemed yet, `null` until the server has listed
 * them once, and why it did not. A later read that fails keeps the last list. */
export function usePendingInvites() {
  const { client } = useAuth();
  const { data, error, refetch } = useQuery({
    queryKey: ['account', 'invites'],
    queryFn: () => client.accounts.invites(),
    staleTime: 0,
  });
  return { pending: data ?? null, error, refresh: () => void refetch() };
}
