import type { AccountAvatar } from '@kromatv/client/accounts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

/** An avatar of the server's first row for a new account to start with, drawn
 * by lot once. Null while the server has not sent them. */
export function useSuggestedAvatar(): AccountAvatar | null {
  const { client } = useAuth();
  const { data } = useQuery(client.query.accounts.avatars());
  const [lot] = useState(Math.random);
  const first = data?.rows[0]?.avatars ?? [];
  return first[Math.floor(lot * first.length)] ?? null;
}
