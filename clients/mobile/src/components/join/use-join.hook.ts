import { areComplete, type Credentials } from '@kromatv/app';
import { apiErrorText } from '@kromatv/client';
import type { SignInButton } from '@kromatv/client/accounts';
import { useState } from 'react';
import { useClientCache } from '#mobile/components/sign-in-hooks';
import { useProviderGate } from '#mobile/components/sign-in-providers.hook';
import { useT } from '#mobile/lib/i18n';
import { useSession } from '#mobile/lib/session';
import { useStartOver } from '#mobile/lib/start-over.hook';
import type { OpenInvitation } from './use-invitation.hook';

function useAttempt() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return { busy, error, setBusy, setError };
}

type Attempt = ReturnType<typeof useAttempt>;

function useJoinDoors() {
  const startOver = useStartOver();
  return {
    enterApp: () => startOver('/(app)/(tabs)'),
    welcome: () => startOver('/(app)/welcome'),
  };
}

function useJoinThroughProvider(
  { serverUrl, serverName, token }: OpenInvitation,
  { setBusy, setError }: Attempt,
) {
  const t = useT();
  const session = useSession();
  const clientFor = useClientCache();
  const doors = useJoinDoors();
  const { methods, notice, press } = useProviderGate({
    ...doors,
    session: { ...session, serverUrl },
    clientFor,
    t,
    serverName,
    invite: token,
    setBusy,
    setError,
  });
  const through = (provider: SignInButton) => {
    session.selectServer(serverUrl);
    void press(provider);
  };
  return { methods, notice, through };
}

function useJoinWithPassword(
  { serverUrl, token }: OpenInvitation,
  { busy, setBusy, setError }: Attempt,
) {
  const t = useT();
  const { adopt } = useSession();
  const clientFor = useClientCache();
  const { welcome } = useJoinDoors();
  return async ({ email, username, password }: Credentials) => {
    if (busy) {
      return;
    }
    setBusy('register');
    setError(null);
    const { register } = clientFor(serverUrl).accounts;
    try {
      adopt(serverUrl, await register(email.trim(), username.trim(), password, token));
      welcome();
    } catch (reason) {
      setBusy(null);
      setError(apiErrorText(reason, t('auth.registerFailed')));
    }
  };
}

/** An account being made with an invitation: `create` makes it with a
 *  password, `through` with a provider, and both open the welcome. */
export function useJoin(invitation: OpenInvitation) {
  const { email = '', username = '' } = invitation;
  const [account, setAccount] = useState<Credentials>({ email, username, password: '' });
  const attempt = useAttempt();
  const provider = useJoinThroughProvider(invitation, attempt);
  const register = useJoinWithPassword(invitation, attempt);
  const ready = areComplete(account);
  const create = () => {
    if (ready) {
      void register(account);
    }
  };
  const change = (typed: Partial<Credentials>) => setAccount((now) => ({ ...now, ...typed }));
  const { busy, error } = attempt;
  return { ...provider, account, change, ready, create, busy: busy !== null, error };
}
