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

/** The way to `page` once a new server answers: its sign-in form, or the
 *  profiles of this phone when one of them is on it. */
function useSignInFor(page: URL): () => Promise<void> {
  const { accounts, switchProfile, selectServer } = useSession();
  const clientFor = useClientCache();
  const startOver = useStartOver();
  const remembered = accounts.some(({ serverUrl }) => serverUrl === page.origin);
  return async () => {
    if (!remembered) {
      await findServer(page.origin, clientFor);
    }
    switchProfile();
    selectServer(page.origin);
    holdLink({ page, approved: true });
    startOver(remembered ? '/sign-in' : '/sign-in?phase=form');
  };
}

function useJoinFrom(invitation: Invitation | null): () => void {
  const router = useRouter();
  return () => {
    if (invitation) {
      const { serverUrl: server, token: invite } = invitation;
      agreeTo(server);
      router.replace({ pathname: '/join', params: { server, invite } });
    }
  };
}

/** What the person who agrees to follow the link to `page` sets off. Its server
 *  hears nothing before. */
export function useOpenLink(page: URL): OpenLink {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invitation = invitationAt(page);
  const join = useJoinFrom(invitation);
  const signIn = useSignInFor(page);

  const proceed = async () => {
    setBusy(true);
    setError(null);
    try {
      await (invitation ? join() : signIn());
    } catch {
      setError(t('connect.serverNotFound'));
      setBusy(false);
    }
  };
  return { invited: invitation !== null, busy, error, proceed };
}
