import type { CastReceiver } from '@kromatv/client/cast';
import { isGoogleCastReceiver } from '@kromatv/core';
import { useEffect, useState } from 'react';
import { requestHeaders } from '#mobile/lib/device';
import { castHost } from '#mobile/lib/google-cast/cast-host';
import { useT } from '#mobile/lib/i18n';
import { useSession } from '#mobile/lib/session';
import { sameAccount } from '#mobile/lib/session/stores';
import type { TvTarget } from '../../../modules/tv-remote';

function useCastHost(receiver: CastReceiver | null): string | null {
  const [host, setHost] = useState<string | null>(null);
  const id = receiver && isGoogleCastReceiver(receiver) ? receiver.id : null;
  useEffect(() => {
    let current = true;
    if (id) {
      void castHost()
        .catch(() => null)
        .then((found) => current && setHost(found));
    }
    return () => {
      current = false;
      setHost(null);
    };
  }, [id]);
  return host;
}

function useKromaTarget(): (receiver: string) => TvTarget['kroma'] {
  const { accounts, client, requestLocale, serverUrl, user } = useSession();
  return (receiver) => {
    const account = accounts.find((a) => serverUrl && user && sameAccount(a, serverUrl, user.id));
    const token = client?.sessionToken;
    if (!account || !token) {
      return undefined;
    }
    const { accessToken, serverUrl: server } = account;
    return { server, receiver, token, accessToken, headers: requestHeaders(requestLocale()) };
  };
}

/** The TV the Lock Screen gives its orders to while `receiver` is driven, or null
 *  when nothing plays there. */
export function useRemoteTarget(receiver: CastReceiver | null): TvTarget | null {
  const t = useT();
  const host = useCastHost(receiver);
  const kromaTarget = useKromaTarget();
  if (!receiver?.nowPlaying) {
    return null;
  }
  const { id, name, nowPlaying } = receiver;
  const words = { device: name, playingOn: t('cast.playingOn', { device: name }) };
  return isGoogleCastReceiver(receiver)
    ? { ...words, googleCast: host ? { host, item: nowPlaying.item.id } : undefined }
    : { ...words, kroma: kromaTarget(id) };
}
