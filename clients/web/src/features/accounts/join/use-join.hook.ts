import { areComplete } from '@kromatv/app';
import { apiErrorText } from '@kromatv/client';
import type { InviteToken, SignInButton } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { EMPTY_ACCOUNT, type NewAccount } from '#web/features/accounts/join/new-account';
import { useSuggestedAvatar } from '#web/features/accounts/join/use-suggested-avatar.hook';
import { useAttempt } from '#web/features/accounts/use-attempt.hook';
import { useAuthFlows } from '#web/shared/lib/accounts/use-auth-flows.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

/** An account being made with `invite`: what is typed so far, the avatar it
 * starts with unless another picture is picked, `create`, which
 * signs its owner in and opens the home, and `through`, which leaves for a
 * provider with the invitation in hand. */
export function useJoin(invite: InviteToken) {
  const t = useT();
  const navigate = useNavigate();
  const { register } = useAuth();
  const flows = useAuthFlows();
  const [account, setAccount] = useState(EMPTY_ACCOUNT);
  const { busy, error, run } = useAttempt();
  const suggested = useSuggestedAvatar();
  const ready = areComplete(account);

  const change = (typed: Partial<NewAccount>) => setAccount((now) => ({ ...now, ...typed }));
  const create = async () => {
    if (!ready) {
      return;
    }
    const { email, username, password, picture } = account;
    await run(
      async () => {
        await register(email.trim(), username.trim(), password, picture ?? suggested, invite);
        void navigate({ to: '/' });
      },
      (reason) => apiErrorText(reason, t('auth.registerFailed')),
    );
  };
  const through = ({ id, label }: SignInButton) =>
    run(
      () => flows.signIn.with(id, { returnTo: '/', invite }),
      (reason) => apiErrorText(reason, t('auth.providerFailed', { provider: label })),
    );

  return { account, suggested, change, ready, busy, error, create, through };
}
