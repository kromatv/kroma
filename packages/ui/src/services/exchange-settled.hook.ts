import type { KromaClient } from '@kromatv/client';
import { useEffect, useState } from 'react';

/** False while `client` trades its account for a session, as it does when an app opens on the
 * page it last saw: a media address read then carries no ticket. */
export function useExchangeSettled({ session }: Pick<KromaClient, 'session'>): boolean {
  const [isSettled, setIsSettled] = useState(() => session.exchangeUnderway() === undefined);
  useEffect(() => {
    if (isSettled) {
      return undefined;
    }
    let isHere = true;
    void Promise.resolve(session.exchangeUnderway()).then(() => isHere && setIsSettled(true));
    return () => {
      isHere = false;
    };
  }, [session, isSettled]);
  return isSettled;
}
