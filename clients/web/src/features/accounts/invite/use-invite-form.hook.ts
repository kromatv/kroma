import { invitationLink } from '@kromatv/admin';
import type { Permission } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { useAttempt } from '#web/features/accounts/use-attempt.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

export const EXPIRY_DAYS = ['1', '7', '30'] as const;
type ExpiryDays = (typeof EXPIRY_DAYS)[number];

export interface MadeInvite {
  link: string;
  expiresAt: number;
}

/** An invitation being made: what it allows, how long it lasts, and the link
 * once the server has made it. A failure takes the last link away. */
export function useInviteForm(onMade: () => void) {
  const t = useT();
  const { client } = useAuth();
  const [permissions, setPermissions] = useState<Permission[]>(['playback']);
  const [expiry, setExpiry] = useState<ExpiryDays>('7');
  const [made, setMade] = useState<MadeInvite | null>(null);
  const { busy, error, run } = useAttempt();

  const create = () =>
    run(
      async () => {
        const invite = await client.accounts.createInvite({
          permissions,
          expiresInDays: Number(expiry),
        });
        const link = invitationLink(invite, window.location.origin);
        setMade({ link, expiresAt: invite.expiresAt });
        onMade();
      },
      (reason) => {
        setMade(null);
        return reason instanceof Error ? reason.message : t('error.serverBody');
      },
    );

  return { permissions, setPermissions, expiry, setExpiry, made, busy, error, create };
}
