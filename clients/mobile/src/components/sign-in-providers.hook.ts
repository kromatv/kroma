import { apiErrorText } from '@kromatv/client';
import type { KromaClient } from '@kromatv/client';
import {
  DEFAULT_SIGN_IN_METHODS,
  type SignInButton,
  type SignInMethods,
} from '@kromatv/client/accounts';
import type { FlowKeys } from '@kromatv/client/sso';
import { type FlowEnd, flowMessage } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useEffect, useState } from 'react';
import { makeClient } from '#mobile/lib/device';
import { authFor } from '#mobile/lib/provider-sign-in';
import type { AuthSession } from '#mobile/lib/session';

export interface ProviderGateDeps {
  session: Pick<AuthSession, 'serverUrl' | 'adopt' | 'requestLocale'>;
  clientFor: (url: string) => KromaClient;
  t: Translate;
  serverName: string;
  enterApp: () => void;
  setBusy: (busy: string | null) => void;
  setError: (error: string | null) => void;
}

// What the person has to do next is a notice; what went wrong is an error.
const LEFT_TO_DO: ReadonlySet<string> = new Set(['requested', 'emailTaken', 'invitationOnly']);

function useSignInMethods({ session, clientFor }: ProviderGateDeps): SignInMethods {
  const { serverUrl } = session;
  const [methods, setMethods] = useState<SignInMethods>(DEFAULT_SIGN_IN_METHODS);
  useEffect(() => {
    if (!serverUrl) {
      return undefined;
    }
    let cancelled = false;
    clientFor(serverUrl)
      .accounts.config()
      .then((config) => {
        if (!cancelled) {
          setMethods(config.signIn ?? DEFAULT_SIGN_IN_METHODS);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [serverUrl, clientFor]);
  return methods;
}

/** The provider half of the sign-in screen: which ways in the current server
 * offers, what pressing a provider's button does, and what a flow that ended
 * without a session leaves behind. */
export function useProviderGate(deps: ProviderGateDeps) {
  const { session, clientFor, t, serverName, enterApp, setBusy, setError } = deps;
  const { serverUrl } = session;
  const methods = useSignInMethods(deps);
  const [notice, setNotice] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<FlowKeys | null>(null);

  const settle = ({ result, keys }: FlowEnd, server: string, provider: string) => {
    if (result.status === 'signedIn') {
      session.adopt(server, result);
      enterApp();
      return;
    }
    const said = t(`sso.${flowMessage(result)}.body`, { provider, server: serverName });
    setWaiting(result.status === 'emailTaken' ? keys : null);
    (LEFT_TO_DO.has(result.status) ? setNotice : setError)(said);
  };

  const press = async ({ id, label }: SignInButton) => {
    if (!serverUrl) {
      return;
    }
    setBusy('provider');
    setError(null);
    setNotice(null);
    try {
      const end = await authFor(serverUrl, clientFor(serverUrl)).signIn.with(id);
      if (end) {
        settle(end, serverUrl, label);
      }
    } catch (error) {
      setError(apiErrorText(error, t('auth.providerFailed', { provider: label })));
    } finally {
      setBusy(null);
    }
  };

  /** Signs in with a password and, when a provider flow just said an account
   * already uses the person's email address, links that identity to the
   * account that signed in: the notice on screen says it will. A link that
   * fails does not undo the sign-in. */
  const loginAndClaim = async (identifier: string, password: string) => {
    if (!serverUrl) {
      throw new Error('no server');
    }
    const signedIn = makeClient(serverUrl, session.requestLocale());
    const result = await signedIn.accounts.login(identifier, password);
    if (waiting) {
      signedIn.setAuthToken(result.token);
      await signedIn.sso.claim(waiting).catch(() => undefined);
      setWaiting(null);
    }
    session.adopt(serverUrl, result);
  };

  return { methods, notice, press, loginAndClaim };
}
