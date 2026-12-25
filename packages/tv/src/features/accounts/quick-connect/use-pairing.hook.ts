import { useEffect, useState } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { canPair, useServerOwner } from '#tv/shared/providers/server-owner';
import { startPairing } from './pairing';
import { connectUrl, pairingQr } from './pairing-qr';

export interface PairingCode {
  code: string;
  qr: string | null;
}

interface Pairing {
  shown: PairingCode | null;
  unavailable: boolean;
}

/** The code that pairs a profile of the active server with this television,
 * once that server has someone to approve it. The profile signs in as soon as
 * it is approved. */
export function usePairing(): Pairing {
  const { client, activeServerUrl } = useConnection();
  const { login } = useAuth();
  const pairable = canPair(useServerOwner().owner);
  const [pairing, setPairing] = useState<Pairing>({ shown: null, unavailable: false });

  useEffect(() => {
    if (!client || !activeServerUrl || !pairable) {
      return undefined;
    }
    return startPairing({
      quickConnect: client.accounts.quickConnect,
      onCode: ({ code, authorizeUrl }) =>
        setPairing({
          shown: { code, qr: pairingQr(authorizeUrl || connectUrl(client.baseUrl, code)) },
          unavailable: false,
        }),
      onApproved: (result) => login(result, activeServerUrl),
      onUnavailable: () => setPairing({ shown: null, unavailable: true }),
    });
  }, [client, activeServerUrl, login, pairable]);

  return pairing;
}
