import type { AuthConfig } from '@kromatv/client/accounts';
import type { FlowEnd } from '@kromatv/core';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  ELSEWHERE,
  endingOf,
  EXPIRED,
  type SsoEnding,
} from '#web/features/accounts/sso/sso-ending';
import { leaveOutcome, tabFlowStore } from '#web/shared/lib/accounts/sso-flow';
import { useAuthFlows } from '#web/shared/lib/accounts/use-auth-flows.hook';
import { safeRedirect } from '#web/shared/lib/navigation/safe-redirect';
import { useAuth } from '#web/shared/lib/providers/auth';

export interface SsoAddress {
  flow?: string;
  code?: string;
}

function flowBegunHere({ flow, code }: SsoAddress) {
  return flow && code && tabFlowStore.load(flow) ? { flow, code } : null;
}

function useArrival() {
  const { enter } = useAuth();
  const navigate = useNavigate();
  const goBackTo = (returnTo: string) =>
    void navigate({ href: safeRedirect(returnTo) ?? '/', replace: true });

  return (end: FlowEnd): SsoEnding | null => {
    const { purpose, provider, result, returnTo } = end;
    if (purpose !== 'signIn') {
      leaveOutcome({ purpose, provider, result });
      goBackTo(returnTo);
      return null;
    }
    if (result.status === 'signedIn') {
      enter(result);
      if (result.isNew) {
        const redirect = safeRedirect(returnTo);
        void navigate({ to: '/welcome', search: { redirect }, replace: true });
      } else {
        goBackTo(returnTo);
      }
      return null;
    }
    return endingOf(end);
  };
}

/** Collects the flow this tab began with the code the address carries. `ending`
 * is `null` while the server answers and once the person is on their way. An
 * address without a flow is where the server sends a return it no longer knows.
 * `config` and `providerId` name who the ending is about. */
export function useSsoReturn(address: SsoAddress) {
  const { client } = useAuth();
  const flows = useAuthFlows();
  const arrive = useArrival();
  const began = useRef(false);
  const [begun] = useState(() => flowBegunHere(address));
  const lost = address.flow ? ELSEWHERE : EXPIRED;
  const [ending, setEnding] = useState<SsoEnding | null>(begun ? null : lost);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [providerId, setProviderId] = useState<string | null>(null);

  const settle = useEffectEvent((end: FlowEnd | null) => {
    setProviderId(end?.provider ?? null);
    setEnding(end ? arrive(end) : ELSEWHERE);
  });

  useEffect(() => {
    if (began.current || !begun) {
      return;
    }
    began.current = true;
    client.accounts.config().then(setConfig, () => undefined);
    flows.resume(begun).then(
      (end) => settle(end),
      () => setEnding(EXPIRED),
    );
  }, [begun, client, flows]);

  return { ending, setEnding, config, providerId };
}
