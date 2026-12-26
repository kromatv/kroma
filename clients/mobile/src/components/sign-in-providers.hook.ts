import { apiErrorText } from '@kromatv/client';
import type { KromaClient } from '@kromatv/client';
import {
  DEFAULT_SIGN_IN_METHODS,
  type InviteToken,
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
import { whenAnswered } from '@kromatv/core/react';

export interface ProviderGateDeps {
  session: Pick<AuthSession, 'serverUrl' | 'adopt' | 'requestLocale'>;
  clientFor: (url: string) => KromaClient;
  t: Translate;
  serverName: string;
  /** The invitation the person arrived on. */
  invite?: InviteToken;
  enterApp: () => void;
  /** Opens the welcome of a person who comes in for the first time. */
  welcome: () => void;
  setBusy: (busy: string | null) => void;
  setError: (error: string | null) => void;
}

const LEFT_TO_DO: ReadonlySet<string> = new Set(['requested', 'emailTaken', 'invitationOnly']);

function useSignInMethods({ session, clientFor }: ProviderGateDeps): SignInMethods {
  const { serverUrl } = session;
  const [methods, setMethods] = useState<SignInMethods>(DEFAULT_SIGN_IN_METHODS);
  useEffect(() => {
    if (!serverUrl) {
      return undefined;
    }
    return whenAnswered(clientFor(serverUrl).accounts.config(), (config) =>
      setMethods(config.signIn ?? DEFAULT_SIGN_IN_METHODS),
    );
  }, [serverUrl, clientFor]);
  return methods;
}

function open({ welcome, enterApp }: ProviderGateDeps, { isNew }: { isNew?: boolean }): void {
  if (isNew) {
    welcome();
  } else {
    enterApp();
  }
}

/** The provider half of the sign-in screen: which ways in the current server
 * offers, what pressing a provider's button does, and what a flow that ended
 * without a session leaves behind. */
export function useProviderGate(deps: ProviderGateDeps) {
  const { session, clientFor, t, serverName, setBusy, setError } = deps;
  const { serverUrl } = session;
  const methods = useSignInMethods(deps);
  const [notice, setNotice] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<FlowKeys | null>(null);

  const settle = ({ result, keys }: FlowEnd, server: string, provider: string) => {
    if (result.status === 'signedIn') {
      session.adopt(server, result);
      open(deps, result);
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
      const end = await authFor(serverUrl, clientFor(serverUrl)).signIn.with(id, {
        invite: deps.invite,
      });
      if (end) {
        settle(end, serverUrl, label);
      }
    } catch (error) {
      setError(apiErrorText(error, t('auth.providerFailed', { provider: label })));
    } finally {
      setBusy(null);
    }
  };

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
