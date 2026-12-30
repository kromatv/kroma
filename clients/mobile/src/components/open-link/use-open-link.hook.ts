import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useClientCache } from '#mobile/components/sign-in-hooks';
import { useT } from '#mobile/lib/i18n';
import { type Invitation, invitationAt } from '#mobile/lib/invitation';
import { agreeTo } from '#mobile/lib/links/agreed-servers';
import { holdLink } from '#mobile/lib/links/held-link';
import { useSession } from '#mobile/lib/session';
import { findServer } from '#mobile/lib/session/find-server';
import { useStartOver } from '#mobile/lib/start-over.hook';

/** A link on its way to be followed: `invited` when it is an invitation. */
export interface OpenLink {
  invited: boolean;
  busy: boolean;
  error: string | null;
  proceed: () => Promise<void>;
}

/** Leaves for the sign-in of the server that `page` is on, and keeps the link
 *  for after it. `phase` is where that screen starts, its profiles when absent. */
export function useSignInFor(page: URL): (phase?: 'form') => void {
  const { switchProfile, selectServer } = useSession();
  const startOver = useStartOver();
  return (phase) => {
    switchProfile();
    selectServer(page.origin);
    holdLink({ page, approved: true });
    startOver(phase ? `/sign-in?phase=${phase}` : '/sign-in');
  };
}

function useJoin(): (invitation: Invitation) => void {
  const router = useRouter();
  return ({ serverUrl: server, token: invite }) => {
    agreeTo(server);
    router.replace({ pathname: '/join', params: { server, invite } });
  };
}

/** What the person who agrees to follow the link to `page` sets off. Its server
 *  hears nothing before. */
export function useOpenLink(page: URL): OpenLink {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invitation = invitationAt(page);
  const join = useJoin();
  const signIn = useSignInFor(page);
  const clientFor = useClientCache();

  const proceed = async () => {
    if (invitation) {
      join(invitation);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await findServer(page.origin, clientFor);
      signIn('form');
    } catch {
      setError(t('connect.serverNotFound'));
      setBusy(false);
    }
  };
  return { invited: invitation !== null, busy, error, proceed };
}
