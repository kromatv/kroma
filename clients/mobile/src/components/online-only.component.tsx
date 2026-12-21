import type { ReactNode } from 'react';
import { useServerReachable } from '#mobile/lib/offline/offline';
import { useSession } from '#mobile/lib/session';

/** `children` while the server answers and someone is signed in, as anything
 *  that reaches a room needs. Nothing otherwise. */
export function OnlineOnly({ children }: Readonly<{ children: ReactNode }>) {
  const reachable = useServerReachable();
  const { status } = useSession();
  return reachable && status === 'signedIn' ? children : null;
}
