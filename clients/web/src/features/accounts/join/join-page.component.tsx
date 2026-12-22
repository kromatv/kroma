import type { InviteToken } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { JoinForm } from '#web/features/accounts/join/join-form.component';
import { offeredMethods } from '#web/features/accounts/offered-methods';
import { PublicOutcome } from '#web/features/accounts/public-outcome.component';
import { PublicScreen } from '#web/features/accounts/public-screen.component';
import { Spinner } from '#web/features/accounts/spinner.component';
import { type TokenStatus, useTokenCheck } from '#web/features/accounts/token/use-token-check.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

interface JoinPageProps {
  invite?: InviteToken;
}

function Face({ invite, status }: Readonly<JoinPageProps & { status: TokenStatus }>) {
  const t = useT();
  const { client } = useWebRuntime();
  const { data: config } = useQuery(client.query.accounts.config());
  if (!invite || status === 'invalid') {
    return (
      <PublicOutcome title={t('auth.inviteInvalidTitle')} desc={t('auth.inviteInvalidDesc')} />
    );
  }
  return status === 'checking' ? (
    <Spinner />
  ) : (
    <JoinForm invite={invite} methods={offeredMethods(config)} />
  );
}

/** Where an invited person creates their account, reached without a session. */
export function JoinPage({ invite }: Readonly<JoinPageProps>) {
  const { client } = useWebRuntime();
  const { status } = useTokenCheck(invite, client.accounts.checkInvite);
  return (
    <PublicScreen>
      <Face invite={invite} status={status} />
    </PublicScreen>
  );
}
