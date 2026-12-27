import type { AuthResult } from '@kromatv/client/accounts';
import type { Auth } from '@kromatv/core';
import { isTestFlow } from '#mobile/lib/provider-sign-in';

interface Router {
  back: () => void;
  canGoBack: () => boolean;
  replace: (href: '/(app)/(tabs)' | '/(app)/welcome' | '/sign-in') => void;
}

/** A provider's return link as the router received it, and what the app holds
 *  to collect it. */
export interface Arrival {
  flow?: string;
  code?: string;
  serverUrl: string | null;
  signedIn: boolean;
  auth: (serverUrl: string) => Pick<Auth, 'resume'>;
  adopt: (serverUrl: string, result: AuthResult) => void;
  router: Router;
}

interface Link {
  serverUrl: string;
  flow: string;
  code: string;
}

function collect(arrival: Arrival, link: Link, leave: () => void) {
  arrival
    .auth(link.serverUrl)
    .resume({ flow: link.flow, code: link.code })
    .then((end) => {
      if (end?.result.status !== 'signedIn') {
        leave();
        return;
      }
      arrival.adopt(link.serverUrl, end.result);
      arrival.router.replace(end.result.isNew ? '/(app)/welcome' : '/(app)/(tabs)');
    }, leave);
}

/** Collects a sign-in the return link carries and opens the app, on the welcome
 *  for a person who comes in for the first time, or gets out of the way: back
 *  to the console for an admin's test, whose own browser collects it, else to
 *  where the person was. */
export function settleReturn(arrival: Arrival) {
  const { flow, code, serverUrl, router } = arrival;
  if (flow && isTestFlow(flow) && router.canGoBack()) {
    router.back();
    return;
  }
  const leave = () => router.replace(arrival.signedIn ? '/(app)/(tabs)' : '/sign-in');
  if (!serverUrl || !flow || !code) {
    leave();
    return;
  }
  collect(arrival, { serverUrl, flow, code }, leave);
}
