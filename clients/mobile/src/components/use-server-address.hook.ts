import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useSession } from '#mobile/lib/session';

/** A server's address as it is typed, and the way to its sign-in form once it
 *  answers. */
export interface ServerAddress {
  address: string;
  busy: boolean;
  error: string | null;
  edit: (address: string) => void;
  submit: () => Promise<void>;
}

export function useServerAddress(): ServerAddress {
  const t = useT();
  const router = useRouter();
  const { connect } = useSession();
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
      await connect(typed);
      router.replace('/sign-in?phase=form');
    } catch {
      setError(t('connect.serverNotFound'));
      setBusy(false);
    }
  };

  return { address, busy, error, edit, submit };
}
