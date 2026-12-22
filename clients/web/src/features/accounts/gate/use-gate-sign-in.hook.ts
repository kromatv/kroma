import { apiErrorText } from '@kromatv/client';
import type { SignInButton } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { pathToReturnTo } from '#web/features/accounts/gate/gate-mode';
import { passkeyFailure, passwordFailure } from '#web/features/accounts/gate/sign-in-failure';
import { isPromptClosed } from '#web/features/accounts/prompt-closed';
import { useAttempt } from '#web/features/accounts/use-attempt.hook';
import { useAuthFlows } from '#web/shared/lib/accounts/use-auth-flows.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

function useReset(run: ReturnType<typeof useAttempt>['run']) {
  const { client } = useAuth();
  const [sent, setSent] = useState(false);
  // A refusal is not told: the screen would answer whether the account exists.
  const ask = async (identifier: string) => {
    await run(
      () => client.accounts.requestReset(identifier),
      () => null,
    );
    setSent(true);
  };
  return { sent, ask, startOver: () => setSent(false) };
}

/** Every way the gate signs someone in, one at a time, and the reset it asks
 * for. `onPasskeyFailed` gets a passkey failure the person did not cause. */
export function useGateSignIn(onPasskeyFailed: (reason: unknown) => void) {
  const t = useT();
  const { login, loginPasskey } = useAuth();
  const flows = useAuthFlows();
  const { busy, error, clear, run } = useAttempt();
  const reset = useReset(run);

  const withPassword = (identifier: string, password: string) =>
    run(
      () => login(identifier, password),
      (reason) => passwordFailure(reason, t),
    );
  const withPasskey = () =>
    run(loginPasskey, (reason) => {
      if (isPromptClosed(reason)) {
        return null;
      }
      onPasskeyFailed(reason);
      return passkeyFailure(reason, t);
    });
  const withProvider = ({ id, label }: SignInButton) =>
    run(
      () => flows.signIn.with(id, { returnTo: pathToReturnTo(window.location) }),
      (reason) => apiErrorText(reason, t('auth.providerFailed', { provider: label })),
    );

  return { busy, error, clear, reset, withPassword, withPasskey, withProvider };
}
