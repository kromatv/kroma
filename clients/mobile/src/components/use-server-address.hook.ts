import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import { readInvitation } from '#mobile/lib/invitation';
import { agreeTo } from '#mobile/lib/links/agreed-servers';
import { useMayBeBlocked } from '#mobile/lib/offline/blocked-address.hook';
import { useSession } from '#mobile/lib/session';

/** A server's address as it is typed, and the way to its sign-in form once it
 *  answers. An invitation link typed there opens the invitation instead. */
export interface ServerAddress {
  address: string;
  busy: boolean;
  error: string | null;
  edit: (address: string) => void;
  submit: () => Promise<void>;
}

async function wayIn(typed: string, connect: (url: string) => Promise<void>): Promise<Href> {
  const invitation = readInvitation(typed);
  if (invitation) {
    const { serverUrl: server, token: invite } = invitation;
    agreeTo(server);
    return { pathname: '/join', params: { server, invite } };
  }
  await connect(typed);
  return '/sign-in?phase=form';
}

export function useServerAddress(): ServerAddress {
  const t = useT();
  const router = useRouter();
  const { connect } = useSession();
  const mayBeBlocked = useMayBeBlocked();
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const edit = (next: string) => {
    setAddress(next);
    setError(null);
  };

  const submit = async () => {
    const typed = address.trim();
    if (!typed || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      router.replace(await wayIn(typed, connect));
    } catch {
      setError(t(mayBeBlocked(typed) ? 'connect.unreachableOnWifi' : 'connect.unreachable'));
      setBusy(false);
    }
  };

  return { address, busy, error, edit, submit };
}
