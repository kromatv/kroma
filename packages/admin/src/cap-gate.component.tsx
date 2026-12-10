import type { Permission } from '@kromatv/client/accounts';
import { Denied, useCap } from '@kromatv/module-sdk';
import type { ReactNode } from 'react';

/** Its page for an account that holds `cap`, and the access-denied panel for
 *  any other, before the page asks the server for anything it would refuse. */
export function CapGate({ cap, children }: Readonly<{ cap: Permission; children: ReactNode }>) {
  return useCap(cap) ? children : <Denied />;
}
