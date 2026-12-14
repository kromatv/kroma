import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useClientCache } from '#mobile/components/sign-in-hooks';
import { settleReturn } from '#mobile/lib/provider-return';
import { authFor } from '#mobile/lib/provider-sign-in';
import { useSession } from '#mobile/lib/session';

/** Where a provider flow comes back when the system hands its return link to
 * the router. The screen that began the flow usually collects it first; this
 * route collects a sign-in when the link is all that arrives, and otherwise
 * only gets out of the way, back to the console for an admin's test. */
export default function ProviderReturn() {
  const { flow, code } = useLocalSearchParams<{ flow?: string; code?: string }>();
  const { serverUrl, status, adopt } = useSession();
  const clientFor = useClientCache();
  const router = useRouter();
  const began = useRef(false);

  useEffect(() => {
    if (began.current) {
      return;
    }
    began.current = true;
    const auth = (url: string) => authFor(url, clientFor(url));
    settleReturn({ flow, code, serverUrl, signedIn: status === 'signedIn', auth, adopt, router });
  }, [adopt, clientFor, code, flow, router, serverUrl, status]);

  return null;
}
